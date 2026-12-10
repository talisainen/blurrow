/**
 * Everything that touches the computer: reading the dropped file, saving next
 * to it, the Open dialog. Inside the Tauri app this calls the Rust side
 * (src-tauri/src/lib.rs). In a plain browser (`pnpm dev`) it falls back to an
 * upload and a download, which is handy for trying the interface.
 */
import { invoke } from '@tauri-apps/api/core'

export const inTauri = '__TAURI_INTERNALS__' in window

/** A photo to open: where it came from, and a way to read its bytes. */
export type Source = { path: string; read: () => Promise<ArrayBuffer> }

const fromPath = (path: string): Source => ({ path, read: () => invoke<ArrayBuffer>('read_file', { path }) })
const fromFile = (file: File): Source => ({ path: file.name, read: () => file.arrayBuffer() })

/**
 * Writes the JPEG as <name>_blurred.jpg next to the original, or in a _blurred
 * subfolder there, and returns its path. (In a browser it is just downloaded.)
 */
export async function saveBlurred(source: Source, jpeg: ArrayBuffer, subfolder: boolean): Promise<string> {
  if (inTauri) {
    return invoke<string>('save_blurred', jpeg, {
      headers: { 'x-source': encodeURIComponent(source.path), 'x-subfolder': subfolder ? '1' : '0' },
    })
  }
  const name = source.path.replace(/\.[^.]+$/, '') + '_blurred.jpg'
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([jpeg], { type: 'image/jpeg' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  return name
}

/** Calls `onDrop` for a dropped file and `onHover` while one is held over the window. */
export async function listenForDrops(onDrop: (s: Source) => void, onHover: (over: boolean) => void) {
  if (inTauri) {
    const { getCurrentWebview } = await import('@tauri-apps/api/webview')
    return getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === 'enter' || payload.type === 'over') onHover(true)
      else onHover(false)
      if (payload.type === 'drop' && payload.paths.length) onDrop(fromPath(payload.paths[0]))
    })
  }
  const over = (e: DragEvent) => {
    e.preventDefault()
    onHover(true)
  }
  const leave = () => onHover(false)
  const drop = (e: DragEvent) => {
    e.preventDefault()
    onHover(false)
    const file = e.dataTransfer?.files[0]
    if (file) onDrop(fromFile(file))
  }
  window.addEventListener('dragover', over)
  window.addEventListener('dragleave', leave)
  window.addEventListener('drop', drop)
  return () => {
    window.removeEventListener('dragover', over)
    window.removeEventListener('dragleave', leave)
    window.removeEventListener('drop', drop)
  }
}

export async function openDialog(): Promise<Source | null> {
  if (inTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const path = await open({
      multiple: false,
      filters: [{ name: 'Photos', extensions: ['jpg', 'jpeg', 'png', 'heic', 'heif', 'JPG', 'JPEG', 'PNG', 'HEIC', 'HEIF'] }],
    })
    return typeof path === 'string' ? fromPath(path) : null
  }
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.jpg,.jpeg,.png,.heic,.heif'
    input.onchange = () => resolve(input.files?.[0] ? fromFile(input.files[0]) : null)
    input.click()
  })
}

/** The "Save to _blurred folder" choice, remembered between launches. Off until ticked. */
const SUBFOLDER_KEY = 'saveToSubfolder'
export const loadSubfolder = () => localStorage.getItem(SUBFOLDER_KEY) === '1'
export const storeSubfolder = (on: boolean) => localStorage.setItem(SUBFOLDER_KEY, on ? '1' : '0')

/** A file given on the command line ("Open with…", or a photo dropped on the program's icon). */
export async function initialFile(): Promise<Source | null> {
  if (!inTauri) return null
  const path = await invoke<string | null>('initial_file')
  return path ? fromPath(path) : null
}
