import { getImage, newImageId, putImage } from './imageStore.js'

const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k))
  } catch {
    return null
  }
}

const toDataURL = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = reject
    r.readAsDataURL(blob)
  })

// Whole session (every project tab, its nodes, view and images) -> one JSON file
export async function exportSession(state) {
  const images = {}
  const boards = []
  for (const tab of state.tabs) {
    const nodes = read(`board:data:${tab.id}`) || []
    for (const n of nodes) {
      const id = n.data?.imgId
      if (id && !images[id]) {
        const blob = await getImage(id)
        if (blob) images[id] = await toDataURL(blob)
      }
    }
    boards.push({ ...tab, nodes, viewport: read(`board:view:${tab.id}`) })
  }
  const payload = { app: 'board', version: 1, savedAt: new Date().toISOString(), active: state.active, boards, images }
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `board-${new Date().toISOString().slice(0, 10)}.board.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Adds the file's projects as new tabs (never overwrites what you have). Returns the new tabs.
export async function importSession(file) {
  const data = JSON.parse(await file.text())
  if (data.app !== 'board' || !Array.isArray(data.boards)) throw new Error('Not a board file')
  const idMap = {}
  for (const [oldId, dataUrl] of Object.entries(data.images || {})) {
    idMap[oldId] = newImageId()
    await putImage(idMap[oldId], await (await fetch(dataUrl)).blob())
  }
  const tabs = data.boards.map((b) => {
    const id = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
    const nodes = (b.nodes || []).map((n) =>
      n.data?.imgId ? { ...n, data: { ...n.data, imgId: idMap[n.data.imgId] || n.data.imgId } } : n,
    )
    localStorage.setItem(`board:data:${id}`, JSON.stringify(nodes))
    if (b.viewport) localStorage.setItem(`board:view:${id}`, JSON.stringify(b.viewport))
    return { id, name: b.name }
  })
  return tabs
}
