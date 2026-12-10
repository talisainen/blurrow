/**
 * Face blur, the same algorithm as the Python version (blur_engine.py).
 *
 * 1. Detail is DESTROYED, not only softened: the area around a shape is
 *    shrunk so the shape is only a few "cells" across, enlarged again and
 *    smoothed with a Gaussian blur. Sharpening cannot bring the face back.
 * 2. A soft mask (feather) blends it in: 100 % inside the shape, fading to
 *    0 % at `feather` pixels OUTSIDE it, so the marked area is fully covered.
 *
 * All sizes are relative to each shape's size. The heavy blurs run on small
 * intermediate images (sigma ≈ 2 px there), which keeps everything fast.
 */

export type Point = [number, number]
export type Shape = { kind: 'ellipse' | 'poly'; points: Point[] } // full-resolution coordinates

export const DEFAULT_STRENGTH = 7 // 1..10
export const DEFAULT_FEATHER = 20 // % of the shape's smaller side

/** Slider 1..10 → how many cells remain across the shape (fewer = stronger). */
export const strengthToCells = (strength: number) => 22 - 2 * strength

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

export const ctx2d = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!

export function bounds(points: Point[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of points) {
    if (x < x0) x0 = x
    if (y < y0) y0 = y
    if (x > x1) x1 = x
    if (y > y1) y1 = y
  }
  return { x0, y0, x1, y1 }
}

export function contains(shape: Shape, x: number, y: number) {
  const { x0, y0, x1, y1 } = bounds(shape.points)
  if (shape.kind === 'ellipse') {
    const rx = (x1 - x0) / 2, ry = (y1 - y0) / 2
    if (rx <= 0 || ry <= 0) return false
    return ((x - x0 - rx) / rx) ** 2 + ((y - y0 - ry) / ry) ** 2 <= 1
  }
  let inside = false
  const p = shape.points
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Blur every shape directly into `canvas`. `scale` converts full-res coords to this canvas. */
export function blurShapes(canvas: HTMLCanvasElement, shapes: Shape[], strength: number, featherPct: number, scale = 1) {
  const cells = strengthToCells(strength)
  for (const shape of shapes) blurOne(canvas, shape, cells, featherPct, scale)
}

function blurOne(canvas: HTMLCanvasElement, shape: Shape, cells: number, featherPct: number, scale: number) {
  const pts = shape.points.map(([x, y]) => [x * scale, y * scale] as Point)
  const { x0, y0, x1, y1 } = bounds(pts)
  const size = Math.min(x1 - x0, y1 - y0)
  if (size < 2) return

  const feather = (featherPct / 100) * size
  const cell = Math.max(size / cells, 1)

  // Work on a crop around the shape only.
  const pad = Math.floor(feather + 2 * cell) + 2
  const bx = Math.max(Math.floor(x0) - pad, 0)
  const by = Math.max(Math.floor(y0) - pad, 0)
  const bw = Math.min(Math.floor(x1) + pad + 1, canvas.width) - bx
  const bh = Math.min(Math.floor(y1) + pad + 1, canvas.height) - by
  if (bw <= 0 || bh <= 0) return
  const ctx = ctx2d(canvas)
  const region = ctx.getImageData(bx, by, bw, bh)

  // 1) destroy detail: average down to cells → enlarge → Gaussian smooth
  const sw = Math.max(1, Math.round(bw / cell))
  const sh = Math.max(1, Math.round(bh / cell))
  const small = boxDownscale(region, sw, sh)
  const blurred = smoothUpscale(small, bw, bh, cell * 0.6)

  // 2) feathered mask, drawn and blurred at a reduced resolution k
  const sigma = feather / 4
  const k = Math.max(1, sigma / 2)
  const mask = makeCanvas(bw / k, bh / k)
  const m = ctx2d(mask)
  const local = pts.map(([x, y]) => [(x - bx) / k, (y - by) / k] as Point)
  const grow = feather / 2 / k
  m.fillStyle = m.strokeStyle = '#fff'
  m.beginPath()
  if (shape.kind === 'ellipse') {
    const b = bounds(local)
    const rx = (b.x1 - b.x0) / 2 + grow, ry = (b.y1 - b.y0) / 2 + grow
    m.ellipse((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, rx, ry, 0, 0, Math.PI * 2)
    m.fill()
  } else {
    local.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)))
    m.closePath()
    m.fill()
    if (grow >= 0.5) {
      // a thick round outline = growing the polygon by `grow`
      m.lineWidth = 2 * grow
      m.lineJoin = m.lineCap = 'round'
      m.stroke()
    }
  }
  if (sigma >= 0.25) blurAlpha(mask, sigma / k)

  // Cut the blurred patch to the mask and lay it over the photo.
  const bctx = ctx2d(blurred)
  bctx.globalCompositeOperation = 'destination-in'
  bctx.imageSmoothingEnabled = true
  bctx.drawImage(mask, 0, 0, bw, bh)
  ctx.drawImage(blurred, bx, by)
}

/** Exact area average: every source pixel goes into the cell it falls in. */
function boxDownscale(src: ImageData, w: number, h: number): HTMLCanvasElement {
  const { width: W, height: H, data } = src
  const sum = new Float64Array(w * h * 3)
  const count = new Uint32Array(w * h)
  const colOf = new Uint32Array(W)
  for (let x = 0; x < W; x++) colOf[x] = Math.min(w - 1, Math.floor((x * w) / W))
  for (let y = 0; y < H; y++) {
    const row = Math.min(h - 1, Math.floor((y * h) / H)) * w
    let i = y * W * 4
    for (let x = 0; x < W; x++, i += 4) {
      const c = row + colOf[x]
      sum[c * 3] += data[i]
      sum[c * 3 + 1] += data[i + 1]
      sum[c * 3 + 2] += data[i + 2]
      count[c]++
    }
  }
  const out = new ImageData(w, h)
  for (let c = 0; c < w * h; c++) {
    const n = count[c] || 1
    out.data[c * 4] = sum[c * 3] / n
    out.data[c * 4 + 1] = sum[c * 3 + 1] / n
    out.data[c * 4 + 2] = sum[c * 3 + 2] / n
    out.data[c * 4 + 3] = 255
  }
  const canvas = makeCanvas(w, h)
  ctx2d(canvas).putImageData(out, 0, 0)
  return canvas
}

/** Enlarge to (w, h) and Gaussian-blur with `sigma` (output pixels), blurring at a size where sigma ≈ 2 px. */
function smoothUpscale(small: HTMLCanvasElement, w: number, h: number, sigma: number) {
  const k = Math.max(1, sigma / 2)
  const mid = makeCanvas(w / k, h / k)
  const mctx = ctx2d(mid)
  mctx.imageSmoothingEnabled = true
  mctx.imageSmoothingQuality = 'high'
  mctx.drawImage(small, 0, 0, mid.width, mid.height)
  const img = mctx.getImageData(0, 0, mid.width, mid.height)
  for (let ch = 0; ch < 3; ch++) blurChannel(img.data, mid.width, mid.height, ch, sigma / k)
  mctx.putImageData(img, 0, 0)
  const out = makeCanvas(w, h)
  const o = ctx2d(out)
  o.imageSmoothingEnabled = true
  o.imageSmoothingQuality = 'high'
  o.drawImage(mid, 0, 0, w, h)
  return out
}

function blurAlpha(canvas: HTMLCanvasElement, sigma: number) {
  const c = ctx2d(canvas)
  const img = c.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  // white everywhere, the shape lives in alpha only
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255
  blurChannel(d, canvas.width, canvas.height, 3, sigma)
  c.putImageData(img, 0, 0)
}

/** Gaussian blur of one RGBA channel, approximated by three box blurs. */
function blurChannel(data: Uint8ClampedArray, w: number, h: number, ch: number, sigma: number) {
  let a = new Float32Array(w * h)
  let b = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) a[i] = data[i * 4 + ch]
  for (const r of boxRadii(sigma)) {
    boxPass(a, b, w, h, r, true)
    boxPass(b, a, w, h, r, false)
  }
  for (let i = 0; i < w * h; i++) data[i * 4 + ch] = a[i]
}

function boxRadii(sigma: number) {
  const n = 3
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1)
  let wl = Math.floor(wIdeal)
  if (wl % 2 === 0) wl--
  const wu = wl + 2
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4))
  return Array.from({ length: n }, (_, i) => ((i < m ? wl : wu) - 1) / 2)
}

/** One running-sum box blur along rows (horizontal) or columns, edges clamped. */
function boxPass(src: Float32Array, dst: Float32Array, w: number, h: number, r: number, horizontal: boolean) {
  if (r < 1) {
    dst.set(src)
    return
  }
  const len = horizontal ? w : h
  const lines = horizontal ? h : w
  const step = horizontal ? 1 : w
  const norm = 1 / (2 * r + 1)
  for (let l = 0; l < lines; l++) {
    const base = horizontal ? l * w : l
    const at = (i: number) => src[base + Math.min(len - 1, Math.max(0, i)) * step]
    let acc = 0
    for (let i = -r; i <= r; i++) acc += at(i)
    for (let i = 0; i < len; i++) {
      dst[base + i * step] = acc * norm
      acc += at(i + r + 1) - at(i - r)
    }
  }
}
