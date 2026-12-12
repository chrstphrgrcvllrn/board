import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
} from '@xyflow/react'
import ImageNode from './nodes/ImageNode.jsx'
import NoteNode from './nodes/NoteNode.jsx'
import LabelNode from './nodes/LabelNode.jsx'
import { exportSession, importSession } from './session.js'
import { compress, deleteImage, newImageId, putImage } from './imageStore.js'

const nodeTypes = { image: ImageNode, note: NoteNode, label: LabelNode }
const OLD_KEY = 'board:v1'
const TABS_KEY = 'board:tabs'
const THEME_KEY = 'board:theme'
const dataKey = (id) => `board:data:${id}`
const viewKey = (id) => `board:view:${id}`

function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

const load = (id) => readJSON(dataKey(id)) || []
const loadViewport = (id) => readJSON(viewKey(id))

const makeId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

function loadTabs() {
  const saved = readJSON(TABS_KEY)
  if (saved?.tabs?.length) return saved
  // first run, or migrate the single board from the earlier version
  const id = makeId()
  const old = localStorage.getItem(OLD_KEY)
  if (old) {
    localStorage.setItem(dataKey(id), old)
    const v = localStorage.getItem('board:viewport')
    if (v) localStorage.setItem(viewKey(id), v)
  }
  return { tabs: [{ id, name: 'Project 1' }], active: id }
}

function initialTheme() {
  const t = localStorage.getItem(THEME_KEY)
  if (t === 'light' || t === 'dark') return t
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const Icon = ({ d, children }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {d ? <path d={d} /> : children}
  </svg>
)

const BOARD_MARK = '__board-elements__'

let seq = Date.now()
const newId = () => `n${seq++}`

async function prepareImage(file) {
  const { blob, w, h } = await compress(file)
  const imgId = newImageId()
  await putImage(imgId, blob)
  return { imgId, w, h }
}

function Board({ boardId }) {
  const [nodes, setNodes, onNodesChange] = useNodesState(() => load(boardId))
  const [mode, setMode] = useState('select')
  const [warn, setWarn] = useState(false)
  const [theme, setTheme] = useState(initialTheme)
  const [savedView] = useState(() => loadViewport(boardId))
  const { screenToFlowPosition, fitView } = useReactFlow()
  const wrap = useRef(null)
  const nodesRef = useRef(nodes)
  nodesRef.current = nodes
  const boardClip = useRef({ items: [], pastes: 0 })

  useEffect(() => {
    try {
      localStorage.setItem(dataKey(boardId), JSON.stringify(nodes.map((n) => ({ ...n, selected: false }))))
      setWarn(false)
    } catch {
      setWarn(true)
    }
  }, [nodes, boardId])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(THEME_KEY, theme)
  }, [theme])

  // Ctrl/Option + drag: leave a copy behind at the original spot, drag the original away
  const onNodeDragStart = useCallback(
    (e, _node, dragged) => {
      if (!e.ctrlKey && !e.altKey) return
      const copies = dragged.map((n) => ({
        ...n,
        id: newId(),
        selected: false,
        dragging: false,
        data: { ...n.data, fresh: false },
      }))
      setNodes((all) => [...copies, ...all])
    },
    [setNodes],
  )

  const center = useCallback(() => {
    const r = wrap.current.getBoundingClientRect()
    return screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
  }, [screenToFlowPosition])

  const add = useCallback((node) => setNodes((n) => [...n.map((x) => ({ ...x, selected: false })), { ...node, id: newId(), selected: true }]), [])

  const addNote = useCallback(
    (text = '') => {
      const p = center()
      add({ type: 'note', position: { x: p.x - 100, y: p.y - 100 }, style: { width: 200, height: 200 }, data: { text, color: '#ffd43b', fresh: !text } })
    },
    [add, center],
  )

  const addLabel = useCallback(() => {
    const p = center()
    add({ type: 'label', position: { x: p.x - 100, y: p.y - 20 }, style: { width: 200, height: 48 }, data: { text: 'Label', size: 24, fresh: true } })
  }, [add, center])

  // paste images (and plain text → note) anywhere on the stage
  useEffect(() => {
    const onCopy = (e) => {
      if (['TEXTAREA', 'INPUT'].includes(document.activeElement?.tagName)) return
      const picked = nodesRef.current.filter((n) => n.selected)
      if (!picked.length) return
      e.preventDefault()
      // marker on the system clipboard so a later paste knows to use the copied elements
      e.clipboardData.setData('text/plain', BOARD_MARK)
      boardClip.current = { items: picked, pastes: 0 }
    }

    const onPaste = async (e) => {
      if (['TEXTAREA', 'INPUT'].includes(document.activeElement?.tagName)) return
      if (e.clipboardData?.getData('text/plain') === BOARD_MARK && boardClip.current.items.length) {
        e.preventDefault()
        const clip = boardClip.current
        clip.pastes += 1
        const off = 30 * clip.pastes
        const copies = clip.items.map((n) => ({
          ...n,
          id: newId(),
          selected: true,
          dragging: false,
          position: { x: n.position.x + off, y: n.position.y + off },
          data: { ...n.data, fresh: false },
        }))
        setNodes((all) => [...all.map((x) => ({ ...x, selected: false })), ...copies])
        return
      }
      const items = [...(e.clipboardData?.items || [])]
      const files = items.filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile()).filter(Boolean)
      if (files.length) {
        e.preventDefault()
        const base = center()
        for (const [i, f] of files.entries()) {
          const { imgId, w, h } = await prepareImage(f)
          const scale = Math.min(1, 480 / w)
          const width = Math.round(w * scale)
          const height = Math.round(h * scale)
          add({
            type: 'image',
            position: { x: base.x - width / 2 + i * 30, y: base.y - height / 2 + i * 30 },
            style: { width, height },
            data: { imgId },
          })
        }
        return
      }
      const text = e.clipboardData?.getData('text/plain')
      if (text) {
        e.preventDefault()
        addNote(text)
      }
    }
    window.addEventListener('copy', onCopy)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('copy', onCopy)
      window.removeEventListener('paste', onPaste)
    }
  }, [add, addNote, center, setNodes])

  // drop image files onto the stage
  const onDrop = async (e) => {
    e.preventDefault()
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))
    for (const [i, f] of files.entries()) {
      const { imgId, w, h } = await prepareImage(f)
      const scale = Math.min(1, 480 / w)
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      add({
        type: 'image',
        position: { x: p.x + i * 30, y: p.y + i * 30 },
        style: { width: Math.round(w * scale), height: Math.round(h * scale) },
        data: { imgId },
      })
    }
  }

  // shortcuts: V select · H hand · N note · T label · Space = temporary hand
  useEffect(() => {
    const onKey = (e) => {
      if (['TEXTAREA', 'INPUT'].includes(document.activeElement?.tagName) || e.metaKey || e.ctrlKey) return
      const k = e.key.toLowerCase()
      if (k === 'v') setMode('select')
      else if (k === 'h') setMode('hand')
      else if (k === 'n') { e.preventDefault(); addNote() }
      else if (k === 't') { e.preventDefault(); addLabel() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [addNote, addLabel])

  return (
    <div className="app" ref={wrap} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStart={onNodeDragStart}
        selectionOnDrag={mode === 'select'}
        panOnDrag={mode === 'hand' ? true : [1, 2]}
        panActivationKeyCode="Space"
        minZoom={0.02}
        maxZoom={4}
        panOnScroll
        zoomOnScroll={false}
        zoomOnPinch
        deleteKeyCode={['Backspace', 'Delete']}
        colorMode={theme}
        defaultViewport={savedView || undefined}
        fitView={!savedView && nodes.length > 0}
        onMoveEnd={(_, vp) => localStorage.setItem(viewKey(boardId), JSON.stringify(vp))}
        fitViewOptions={{ padding: 0.1, maxZoom: 1 }}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={24} size={1.5} />
        <Controls />
        <MiniMap pannable zoomable />
      </ReactFlow>

      <div className="toolbar" role="toolbar" aria-label="Board tools">
        <button className={mode === 'select' ? 'on' : ''} onClick={() => setMode('select')} title="Select (V)" aria-label="Select">
          <Icon d="M5 3l14 8-6 2-2 6z" />
        </button>
        <button className={mode === 'hand' ? 'on' : ''} onClick={() => setMode('hand')} title="Hand (H)" aria-label="Hand">
          <Icon d="M8 13V5a1.5 1.5 0 013 0v6m0-6a1.5 1.5 0 013 0v6m0-4a1.5 1.5 0 013 0v8a6 6 0 01-6 6h-1a6 6 0 01-5-3l-2.5-4a1.5 1.5 0 012.5-1.5L8 15" />
        </button>
        <span className="sep" />
        <button onClick={() => addNote()} title="Add note (N)">
          <Icon><path d="M4 4h16v11l-5 5H4z" /><path d="M15 20v-5h5" /></Icon>
          <span>Note</span>
        </button>
        <button onClick={addLabel} title="Add label (T)">
          <Icon d="M5 6V4h14v2M12 4v16M9 20h6" />
          <span>Label</span>
        </button>
        <span className="sep" />
        <button onClick={() => fitView({ duration: 300, padding: 0.1 })} title="Fit to content" aria-label="Fit">
          <Icon d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </button>
        <button
          onClick={() => nodes.length && confirm('Clear the whole board?') && setNodes([])}
          title="Clear board"
          aria-label="Clear"
        >
          <Icon d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
        </button>
        <span className="sep" />
        <button
          onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? (
            <Icon><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Icon>
          ) : (
            <Icon d="M21 13A9 9 0 1111 3a7 7 0 0010 10z" />
          )}
        </button>
      </div>

      {nodes.length === 0 && (
        <div className="empty">
          <div className="empty-card">
            <h2>Your board is empty</h2>
            <p><kbd>⌘</kbd><kbd>V</kbd> paste an image or text</p>
            <p><kbd>N</kbd> add a note &nbsp; <kbd>T</kbd> add a label</p>
            <p>Scroll to pan · <kbd>⌘</kbd> scroll or pinch to zoom</p>
          </div>
        </div>
      )}
      {warn && <div className="warn">Storage is full — board changes are no longer saved.</div>}
    </div>
  )
}

function Tabs({ state, setState }) {
  const [editing, setEditing] = useState(null)
  const { tabs, active } = state
  const fileRef = useRef(null)
  const infoRef = useRef(null)
  const [info, setInfo] = useState(false)

  useEffect(() => {
    if (!info) return
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !infoRef.current?.contains(e.target)) setInfo(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [info])

  const onOpen = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const added = await importSession(file)
      if (added.length) setState({ tabs: [...tabs, ...added], active: added[0].id })
    } catch {
      alert('Could not open that file — is it a saved board session?')
    }
  }

  const addTab = () => {
    const id = makeId()
    setState({ tabs: [...tabs, { id, name: `Project ${tabs.length + 1}` }], active: id })
  }
  const rename = (id, name) => {
    setEditing(null)
    const n = name.trim()
    if (n) setState({ ...state, tabs: tabs.map((t) => (t.id === id ? { ...t, name: n } : t)) })
  }
  const close = (e, tab) => {
    e.stopPropagation()
    if (!confirm(`Delete "${tab.name}" and everything on it?`)) return
    load(tab.id).forEach((n) => n.data?.imgId && deleteImage(n.data.imgId))
    localStorage.removeItem(dataKey(tab.id))
    localStorage.removeItem(viewKey(tab.id))
    const i = tabs.findIndex((t) => t.id === tab.id)
    const rest = tabs.filter((t) => t.id !== tab.id)
    if (!rest.length) {
      const id = makeId()
      setState({ tabs: [{ id, name: 'Project 1' }], active: id })
    } else {
      setState({ tabs: rest, active: active === tab.id ? rest[Math.max(0, i - 1)].id : active })
    }
  }

  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tab"
          aria-selected={t.id === active}
          className={`tab ${t.id === active ? 'on' : ''}`}
          onClick={() => setState({ ...state, active: t.id })}
          onDoubleClick={() => setEditing(t.id)}
          title="Double-click to rename"
        >
          {editing === t.id ? (
            <input
              autoFocus
              defaultValue={t.name}
              onFocus={(e) => e.target.select()}
              onBlur={(e) => rename(t.id, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.target.blur()
                if (e.key === 'Escape') setEditing(null)
              }}
            />
          ) : (
            <span>{t.name}</span>
          )}
          <button className="x" onClick={(e) => close(e, t)} aria-label={`Delete ${t.name}`}>×</button>
        </div>
      ))}
      <button className="add-tab" onClick={addTab} title="New project" aria-label="New project">+</button>
      <div className="tabs-actions">
        <button onClick={() => exportSession(state)} title="Save session to a file">Save file</button>
        <button onClick={() => fileRef.current.click()} title="Open a saved session file (adds its projects as new tabs)">Open file</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={onOpen} />
        <div className="info" ref={infoRef}>
          <button className="info-btn" onClick={() => setInfo((v) => !v)} aria-label="About saving" aria-expanded={info} title="About saving">
            !
          </button>
          {info && (
            <div className="info-pop" role="dialog">
              <h3>Saving</h3>
              <ul>
                <li>Every change saves to your local storage, so when you refresh it won't be lost.</li>
                <li>If you want to save your project, use <b>Save file</b> and <b>Open file</b>.</li>
              </ul>
              <h3>Tips</h3>
              <ul>
                <li>Hold <b>Ctrl</b> (or <b>Option</b> on Mac) and drag an element to duplicate it.</li>
                <li>Or select an element and press <b>⌘C</b> then <b>⌘V</b> (Ctrl on Windows) to duplicate it.</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [state, setState] = useState(loadTabs)
  useEffect(() => {
    localStorage.setItem(TABS_KEY, JSON.stringify(state))
  }, [state])

  return (
    <div className="shell">
      <Tabs state={state} setState={setState} />
      <div className="stage">
        <ReactFlowProvider key={state.active}>
          <Board boardId={state.active} />
        </ReactFlowProvider>
      </div>
    </div>
  )
}
