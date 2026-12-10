import { HugeiconsIcon } from '@hugeicons/react'
import { CircleIcon, Delete02Icon, DrawingModeIcon, FloppyDiskIcon, FolderOpenIcon, Loading03Icon, Tick02Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassTabs } from '@/components/liquid-glass'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { Checkbox } from '@/components/liquid-glass/controls/Checkbox'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'

import { blurShapes, bounds, contains, ctx2d, DEFAULT_FEATHER, DEFAULT_STRENGTH, makeCanvas, type Point, type Shape } from './engine/blur'
import { copyCanvas, decode, encodeJpeg, extOf, nameOf, previewOf, SUPPORTED } from './engine/image-io'
import { Help } from './Help'
import { initialFile, listenForDrops, loadSubfolder, openDialog, saveBlurred, storeSubfolder, type Source } from './platform'

type Tool = 'ellipse' | 'poly'
type Photo = { source: Source; full: HTMLCanvasElement; preview: HTMLCanvasElement; scale: number }

const SAVED_FOR = 1600 // ms the button shows "Saved" before it is ready again

const nextFrame = () => new Promise((r) => setTimeout(r, 30))

export default function App() {
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [shapes, setShapes] = useState<Shape[]>([])
  const [tool, setTool] = useState<Tool>('poly') // free-form by default
  const [strength, setStrength] = useState(DEFAULT_STRENGTH)
  const [feather, setFeather] = useState(DEFAULT_FEATHER)
  const [outlines, setOutlines] = useState(true)
  const [hover, setHover] = useState(false)
  const [loading, setLoading] = useState(false)
  const [draft, setDraft] = useState<Point[] | null>(null) // the shape being drawn (for the screen)
  const drawing = useRef<Point[] | null>(null) // the same points, always current
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [subfolder, setSubfolder] = useState(loadSubfolder)
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [help, setHelp] = useState(false)

  const stage = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLCanvasElement>(null) // the photo on screen
  const ambient = useRef<HTMLCanvasElement>(null) // blurred photo behind everything, for the glass to bend
  const rendered = useRef<HTMLCanvasElement | null>(null) // preview with blur applied
  const added = useRef<Shape | null>(null) // set when only one shape was added: render it alone

  // ── open a photo (the previous one is dropped without saving) ──────────────
  const load = useCallback(async (source: Source) => {
    const ext = extOf(source.path)
    if (!SUPPORTED.includes(ext)) {
      toast.error('Not a supported photo', { description: `${nameOf(source.path)} — use JPEG, PNG or HEIC` })
      return
    }
    setLoading(true)
    try {
      await nextFrame()
      const full = await decode(await source.read(), ext)
      const { canvas: preview, scale } = previewOf(full)
      rendered.current = null
      setShapes([])
      setSaving('idle')
      setPhoto({ source, full, preview, scale })
    } catch (e) {
      toast.error('Cannot open the photo', { description: `${nameOf(source.path)}: ${(e as Error).message ?? e}` })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let stop: (() => void) | undefined
    listenForDrops(load, setHover).then((unlisten) => (stop = unlisten))
    initialFile().then((s) => s && load(s))
    return () => stop?.()
  }, [load])

  const open = useCallback(async () => {
    const s = await openDialog()
    if (s) load(s)
  }, [load])

  // ── render the preview: everything again, or just the shape that was added ─
  const paint = useCallback(() => {
    const c = view.current
    if (!c || !rendered.current) return
    c.width = rendered.current.width
    c.height = rendered.current.height
    ctx2d(c).drawImage(rendered.current, 0, 0)
  }, [])

  useEffect(() => {
    if (!photo) return
    const one = added.current
    added.current = null
    if (one && rendered.current) {
      blurShapes(rendered.current, [one], strength, feather, photo.scale)
      paint()
      return
    }
    const id = setTimeout(() => {
      // a short pause, so dragging a slider does not queue up dozens of renders
      const c = copyCanvas(photo.preview)
      blurShapes(c, shapes, strength, feather, photo.scale)
      rendered.current = c
      paint()
    }, rendered.current ? 60 : 0)
    return () => clearTimeout(id)
  }, [photo, shapes, strength, feather, paint])

  // The ambient backdrop: the photo shrunk to a few pixels (a very soft blur), darkened.
  useEffect(() => {
    const a = ambient.current
    if (!a || !photo) return
    const small = makeCanvas(48, (48 * photo.preview.height) / photo.preview.width)
    const s = ctx2d(small)
    s.imageSmoothingQuality = 'high'
    s.drawImage(photo.preview, 0, 0, small.width, small.height)
    a.width = small.width
    a.height = small.height
    const c = ctx2d(a)
    c.drawImage(small, 0, 0)
    c.fillStyle = 'rgba(10,10,12,0.55)'
    c.fillRect(0, 0, a.width, a.height)
  }, [photo])

  // ── fit the photo into the stage ───────────────────────────────────────────
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const fit = photo ? Math.min(box.w / photo.full.width, box.h / photo.full.height) : 0
  const shown = photo ? { w: photo.full.width * fit, h: photo.full.height * fit } : { w: 0, h: 0 }

  // ── drawing with the mouse ─────────────────────────────────────────────────
  /** Screen position → full-resolution image coordinates. */
  const toImage = (el: Element, clientX: number, clientY: number): Point => {
    const r = el.getBoundingClientRect()
    const x = ((clientX - r.left) / r.width) * photo!.full.width
    const y = ((clientY - r.top) / r.height) * photo!.full.height
    return [Math.min(Math.max(x, 0), photo!.full.width), Math.min(Math.max(y, 0), photo!.full.height)]
  }
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || !photo) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = toImage(e.currentTarget, e.clientX, e.clientY)
    drawing.current = tool === 'ellipse' ? [p, p] : [p]
    setDraft(drawing.current)
  }
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const draft = drawing.current
    if (!draft) return
    let [x, y] = toImage(e.currentTarget, e.clientX, e.clientY)
    if (tool === 'ellipse') {
      const [ax, ay] = draft[0]
      if (e.shiftKey) {
        // circle
        const d = Math.max(Math.abs(x - ax), Math.abs(y - ay))
        x = ax + (x >= ax ? d : -d)
        y = ay + (y >= ay ? d : -d)
      }
      drawing.current = [draft[0], [x, y]]
    } else {
      // If the browser was busy, it hands over the skipped positions together (coalesced).
      const events = e.nativeEvent.getCoalescedEvents?.() ?? []
      const el = e.currentTarget
      const all = events.length ? events.map((ev) => toImage(el, ev.clientX, ev.clientY)) : [[x, y] as Point]
      const pts = [...draft]
      for (const [px, py] of all) {
        const [lx, ly] = pts[pts.length - 1]
        if ((Math.abs(px - lx) + Math.abs(py - ly)) * fit >= 3) pts.push([px, py]) // a point every ~3 screen px
      }
      if (pts.length === draft.length) return
      drawing.current = pts
    }
    setDraft(drawing.current)
  }
  const onUp = () => {
    const draft = drawing.current
    if (!draft) return
    const shape: Shape = { kind: tool, points: draft }
    drawing.current = null
    setDraft(null)
    const b = bounds(draft)
    if (Math.min(b.x1 - b.x0, b.y1 - b.y0) >= 4 && (tool === 'ellipse' || draft.length >= 3)) {
      added.current = shape
      setShapes((s) => [...s, shape])
    }
  }
  const onRightClick = (e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault()
    const [x, y] = toImage(e.currentTarget, e.clientX, e.clientY)
    const i = shapes.findLastIndex((s) => contains(s, x, y))
    if (i >= 0) setShapes(shapes.filter((_, j) => j !== i))
  }

  const undo = () => setShapes((s) => s.slice(0, -1))
  const clear = () => setShapes([])

  // ── save: full resolution, no questions asked ──────────────────────────────
  const busy = useRef(false)
  const save = useCallback(async () => {
    if (!photo || busy.current) return
    busy.current = true
    setSaving('saving')
    try {
      await nextFrame() // let the button show "Saving" first
      const c = copyCanvas(photo.full)
      blurShapes(c, shapes, strength, feather, 1)
      const out = await saveBlurred(photo.source, await encodeJpeg(c), subfolder)
      setSaving('saved')
      toast.success('Saved', { description: out })
      setTimeout(() => setSaving((s) => (s === 'saved' ? 'idle' : s)), SAVED_FOR)
    } catch (e) {
      setSaving('idle')
      toast.error('Could not save', { description: String((e as Error)?.message ?? e) })
    } finally {
      busy.current = false
    }
  }, [photo, shapes, strength, feather, subfolder])

  const toggleSubfolder = (on: boolean) => {
    setSubfolder(on)
    storeSubfolder(on)
  }

  // ── keyboard ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (help) return // the help pane has the keyboard while it is open
      if (mod && k === 's') save()
      else if (mod && k === 'z') undo()
      else if (mod && k === 'o') open()
      else if (!mod && k === 'e') setTool('ellipse')
      else if (!mod && k === 'f') setTool('poly')
      else if (e.key === 'F1' || e.key === '?') setHelp(true)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, save, help])

  const path = (s: Point[], kind: Tool, closed: boolean) => {
    if (kind === 'ellipse') {
      const b = bounds(s)
      return <ellipse cx={(b.x0 + b.x1) / 2} cy={(b.y0 + b.y1) / 2} rx={(b.x1 - b.x0) / 2} ry={(b.y1 - b.y0) / 2} vectorEffect="non-scaling-stroke" />
    }
    const d = s.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('') + (closed ? 'Z' : '')
    return <path d={d} vectorEffect="non-scaling-stroke" />
  }

  return (
    <div className="relative isolate h-dvh w-full overflow-hidden bg-neutral-950 text-white select-none" onContextMenu={(e) => e.preventDefault()}>
      {/* the photo's colours, softly, behind everything */}
      <canvas ref={ambient} aria-hidden className={`absolute inset-0 -z-10 size-full object-cover transition-opacity duration-500 ${photo ? 'opacity-100' : 'opacity-0'}`} />

      {/* ── top bar: name · tool · actions ── */}
      <header className="absolute inset-x-0 top-0 z-10 flex h-16 items-center gap-2 px-4">
        <span className="mr-2 text-[15px] tracking-tight">
          <span className="font-light">Face</span>
          <span className="font-semibold">Blur</span>
        </span>
        <GlassButton icon={<HugeiconsIcon icon={FolderOpenIcon} />} iconPosition="start" onClick={open}>
          Open
        </GlassButton>
        <Help open={help} onOpenChange={setHelp} />
        <div className="mx-auto">
          <GlassTabs
            aria-label="Shape"
            value={tool}
            onValueChange={(v) => setTool(v as Tool)}
            highlightClassName="bg-white/90 dark:bg-neutral-700"
            options={[
              { value: 'ellipse', label: 'Ellipse', icon: <HugeiconsIcon icon={CircleIcon} /> },
              { value: 'poly', label: 'Free-form', icon: <HugeiconsIcon icon={DrawingModeIcon} /> },
            ]}
          />
        </div>
        <GlassButtonGroup aria-label="Edit" disabled={!shapes.length}>
          <GlassButtonGroupItem reveal="Undo" onClick={undo}>
            <HugeiconsIcon icon={Undo02Icon} />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem reveal="Clear" onClick={clear}>
            <HugeiconsIcon icon={Delete02Icon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassButton
          material="tinted"
          className={`ml-2 text-white transition-colors ${saving === 'saved' ? 'bg-green-600' : 'bg-blue-600'}`}
          disabled={!photo}
          icon={<HugeiconsIcon icon={saving === 'saved' ? Tick02Icon : saving === 'saving' ? Loading03Icon : FloppyDiskIcon} className={saving === 'saving' ? 'animate-spin' : ''} />}
          iconPosition="start"
          onClick={save}
        >
          {saving === 'saved' ? 'Saved' : saving === 'saving' ? 'Saving…' : 'Save'}
        </GlassButton>
      </header>

      {/* ── the photo ── */}
      <main ref={stage} className="absolute inset-x-4 top-16 bottom-28 flex items-center justify-center">
        {photo ? (
          <div className="relative shadow-2xl shadow-black/50" style={{ width: shown.w, height: shown.h }}>
            <canvas ref={view} className="absolute inset-0 size-full rounded-sm" />
            <svg
              className="absolute inset-0 size-full cursor-crosshair touch-none"
              viewBox={`0 0 ${photo.full.width} ${photo.full.height}`}
              preserveAspectRatio="none"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onContextMenu={onRightClick}
            >
              {outlines && (
                <g fill="none" stroke="#ffe600" strokeWidth={1.5} strokeDasharray="5 4">
                  {shapes.map((s, i) => (
                    <g key={i}>{path(s.points, s.kind, true)}</g>
                  ))}
                </g>
              )}
              {draft && (
                <g fill="none" stroke="#38d6ff" strokeWidth={2}>
                  {path(draft, tool, false)}
                </g>
              )}
            </svg>
          </div>
        ) : (
          <button
            type="button"
            onClick={open}
            className={`flex size-full cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed transition-colors ${
              hover ? 'border-blue-400 bg-blue-500/10' : 'border-white/15 hover:border-white/25'
            }`}
          >
            <span className="text-2xl font-medium text-white/80">{loading ? 'Opening…' : 'Drop a photo here'}</span>
            <span className="text-sm text-white/45">JPEG · PNG · HEIC — or click to choose</span>
            <span className="mt-6 max-w-md text-center text-sm leading-relaxed text-white/45">
              Draw around each face · right-click an area to delete it · <b className="font-medium text-white/70">Save</b> writes{' '}
              <i>name</i>_blurred.jpg next to the photo
            </span>
          </button>
        )}
        {!photo && (
          <button
            type="button"
            onClick={() => setHelp(true)}
            className="absolute bottom-6 cursor-pointer text-sm text-blue-400 underline-offset-4 hover:underline"
          >
            How to use · F1
          </button>
        )}
        {photo && hover && <div className="pointer-events-none absolute inset-0 rounded-3xl border-2 border-dashed border-blue-400 bg-blue-500/10" />}
      </main>

      {/* ── bottom panel: settings ── */}
      <footer className="absolute inset-x-0 bottom-4 flex justify-center px-4">
        <div className="flex items-center gap-8 rounded-2xl border border-white/10 bg-neutral-900/75 px-6 py-3">
          <div className="w-52">
            <RangeSlider label="Blur strength" min={1} max={10} value={strength} onChange={setStrength} size="sm" />
          </div>
          <div className="w-52">
            <RangeSlider label="Feather %" min={0} max={50} value={feather} onChange={setFeather} size="sm" color="#34c759" />
          </div>
          <Switch label="Outlines" size="sm" checked={outlines} onChange={setOutlines} />
          <div className="flex w-44 flex-col items-end gap-1 text-right text-xs text-white/55">
            {photo ? (
              <div className="w-full truncate">
                <div className="truncate text-white/80">{nameOf(photo.source.path)}</div>
                {photo.full.width} × {photo.full.height} · {shapes.length} {shapes.length === 1 ? 'area' : 'areas'}
              </div>
            ) : (
              <div>No photo</div>
            )}
            {/* where Save writes: kept quiet on purpose, a small muted line under the file info */}
            <div className="flex items-center gap-1.5">
              <span className="-my-2 inline-flex">
                <Checkbox label="" size="sm" checked={subfolder} onChange={toggleSubfolder} />
              </span>
              <span
                className={`cursor-pointer select-none ${subfolder ? 'text-white/80' : ''}`}
                onClick={() => toggleSubfolder(!subfolder)}
              >
                Save to _blurred folder
              </span>
            </div>
          </div>
        </div>
      </footer>

      <GlassToaster title="Notifications" side="bottom" align="end" />
    </div>
  )
}
