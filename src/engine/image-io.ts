/** Loading photos (JPEG, PNG, HEIC) into canvases, and encoding the result as JPEG. */
import { makeCanvas, ctx2d } from './blur'

export const SUPPORTED = ['jpg', 'jpeg', 'png', 'heic', 'heif']
export const PREVIEW_MAX_SIDE = 2400 // the on-screen preview is computed at this size (fast)

export const extOf = (path: string) => path.split('.').pop()?.toLowerCase() ?? ''
export const nameOf = (path: string) => path.split(/[\\/]/).pop() ?? path

/** Decode file bytes into a full-resolution canvas, rotated upright, transparency on white. */
export async function decode(bytes: ArrayBuffer, ext: string): Promise<HTMLCanvasElement> {
  if (ext === 'heic' || ext === 'heif') return decodeHeic(bytes)
  const type = ext === 'png' ? 'image/png' : 'image/jpeg'
  const bitmap = await createImageBitmap(new Blob([bytes], { type }), { imageOrientation: 'from-image' })
  const canvas = makeCanvas(bitmap.width, bitmap.height)
  const ctx = ctx2d(canvas)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return canvas
}

let heif: Promise<any> | undefined

async function decodeHeic(bytes: ArrayBuffer) {
  // The decoder (WebAssembly, ~2 MB) is loaded the first time a HEIC photo is opened.
  heif ??= import('libheif-js/libheif-wasm/libheif-bundle.mjs').then((m: any) => m.default())
  const libheif = await heif
  const images = new libheif.HeifDecoder().decode(new Uint8Array(bytes))
  if (!images?.length) throw new Error('Not a readable HEIC image')
  const image = images[0] // the primary image; rotation from the file is applied by libheif
  const w = image.get_width(), h = image.get_height()
  const canvas = makeCanvas(w, h)
  const ctx = ctx2d(canvas)
  const target = ctx.createImageData(w, h)
  await new Promise<void>((resolve, reject) =>
    image.display(target, (result: ImageData | null) => (result ? resolve() : reject(new Error('HEIC decoding failed')))),
  )
  ctx.putImageData(target, 0, 0)
  for (const img of images) img.free?.()
  return canvas
}

/** A smaller copy for the screen, scaled down in halving steps for a clean result. */
export function previewOf(full: HTMLCanvasElement) {
  const scale = Math.min(1, PREVIEW_MAX_SIDE / Math.max(full.width, full.height))
  let src = full
  while (src.width * 0.5 > full.width * scale) {
    const half = makeCanvas(src.width / 2, src.height / 2)
    const c = ctx2d(half)
    c.imageSmoothingQuality = 'high'
    c.drawImage(src, 0, 0, half.width, half.height)
    src = half
  }
  const out = makeCanvas(full.width * scale, full.height * scale)
  const c = ctx2d(out)
  c.imageSmoothingQuality = 'high'
  c.drawImage(src, 0, 0, out.width, out.height)
  return { canvas: out, scale: out.width / full.width }
}

export function copyCanvas(src: HTMLCanvasElement) {
  const c = makeCanvas(src.width, src.height)
  ctx2d(c).drawImage(src, 0, 0)
  return c
}

/** JPEG quality 95. Canvas encoding writes no EXIF, so GPS location etc. are removed. */
export function encodeJpeg(canvas: HTMLCanvasElement): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? b.arrayBuffer().then(resolve, reject) : reject(new Error('JPEG encoding failed'))), 'image/jpeg', 0.95),
  )
}
