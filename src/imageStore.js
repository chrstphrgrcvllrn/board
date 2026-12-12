// Images live in IndexedDB (hundreds of MB); localStorage only keeps a small id reference.
const DB = 'board-images'
const STORE = 'blobs'

let dbp
function db() {
  dbp ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbp
}

async function tx(mode, fn) {
  const d = await db()
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode)
    const r = fn(t.objectStore(STORE))
    t.oncomplete = () => resolve(r?.result)
    t.onerror = () => reject(t.error)
  })
}

export const putImage = (id, blob) => tx('readwrite', (s) => s.put(blob, id))
export const getImage = (id) => tx('readonly', (s) => s.get(id))
export const deleteImage = (id) => tx('readwrite', (s) => s.delete(id))

const MAX_SIDE = 2400

// Downscale large images and re-encode as WebP (keeps transparency) to keep storage small.
export async function compress(file) {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h)
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.9))
  return { blob: blob || file, w: bmp.width, h: bmp.height }
}

export const newImageId = () => `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
