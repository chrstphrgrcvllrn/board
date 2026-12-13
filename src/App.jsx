import { useCallback, useEffect, useRef, useState } from 'react'
import {
  useViewport,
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
import ArrowNode, { ARROW_COLORS } from './nodes/ArrowNode.jsx'
import DrawNode from './nodes/DrawNode.jsx'
import CodeNode from './nodes/CodeNode.jsx'
import { createPortal } from 'react-dom'
import { Toaster, toast } from 'sonner'
import ChecklistNode from './nodes/ChecklistNode.jsx'
import { looksLikeCode } from './highlight.js'
import ColorPicker from './nodes/ColorPicker.jsx'
import { exportSession, importSession } from './session.js'
import { compress, deleteImage, getImage, newImageId, putImage } from './imageStore.js'

const nodeTypes = { image: ImageNode, note: NoteNode, label: LabelNode, arrow: ArrowNode, draw: DrawNode, code: CodeNode, list: ChecklistNode }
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

const isTyping = () => {
  const a = document.activeElement
  return ['TEXTAREA', 'INPUT'].includes(a?.tagName) || !!a?.isContentEditable
}

const BOARD_MARK = '__board-elements__'

let seq = Date.now()
const newId = () => `n${seq++}`

// every dropped/pasted image gets this width on the canvas, regardless of its pixel size or the current zoom
const IMAGE_WIDTH = 400

async function prepareImage(file) {
  const { blob, w, h } = await compress(file)
  const imgId = newImageId()
  await putImage(imgId, blob)
  return { imgId, w, h }
}

// Dot pattern: radial-gradient(var(--pattern-fg) 1px, transparent 0), kept in step with pan and zoom
function DotGrid({ gap }) {
  const { x, y, zoom } = useViewport()
  const step = Math.max(gap * zoom, 12)
  return (
    <div
      className="react-flow__background dot-grid"
      style={{
        backgroundImage: 'radial-gradient(var(--pattern-fg) 1px, transparent 0)',
        backgroundSize: `${step}px ${step}px`,
        backgroundPosition: `${x}px ${y}px`,
      }}
    />
  )
}

function Board({ boardId }) {
  const [nodes, setNodes, onNodesChange] = useNodesState(() => load(boardId))
  const [mode, setMode] = useState('select')
  const [pen, setPen] = useState({ color: ARROW_COLORS[0], width: 4 })
  const penRef = useRef(pen)
  penRef.current = pen
  const [tool, setTool] = useState(null) // note | label | arrow: armed, waiting for a click on the stage
  const [theme, setTheme] = useState(initialTheme)
  const [savedView] = useState(() => loadViewport(boardId))
  const { screenToFlowPosition, fitView, getZoom } = useReactFlow()
  const wrap = useRef(null)
  const nodesRef = useRef(nodes)
  nodesRef.current = nodes
  const boardClip = useRef({ items: [], pastes: 0 })

  useEffect(() => {
    try {
      localStorage.setItem(dataKey(boardId), JSON.stringify(nodes.map((n) => ({ ...n, selected: false }))))
      toast.dismiss('storage-full')
    } catch {
      toast.error('Storage is full — changes are no longer saved', {
        id: 'storage-full',
        duration: Infinity,
        description: 'Use Save file to keep a copy, then remove some images.',
      })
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
    (text = '', at) => {
      const p = at || center()
      add({ type: 'note', position: { x: p.x - 100, y: p.y - 100 }, style: { width: 200, height: 200 }, data: { text, color: '#ffd43b', fresh: !text } })
    },
    [add, center],
  )

  const addCode = useCallback(
    (code = '', at) => {
      const p = at || center()
      const lines = code ? code.split('\n').length : 4
      const longest = code ? Math.max(...code.split('\n').map((l) => l.length)) : 24
      const width = Math.min(640, Math.max(260, longest * 11 + 56))
      const height = Math.min(520, Math.max(110, lines * 27 + 44))
      add({ type: 'code', position: { x: p.x - width / 2, y: p.y - height / 2 }, style: { width, height }, data: { code, bg: '#0f172a', fs: 17, fresh: !code } })
    },
    [add, center],
  )

  const addList = useCallback(
    (at) => {
      const p = at || center()
      add({
        type: 'list',
        position: { x: p.x - 190, y: p.y - 130 },
        style: { width: 380 },
        data: { title: '', color: '#fffdf5', items: [{ id: Math.random().toString(36).slice(2, 8), text: '', done: false }] },
      })
    },
    [add, center],
  )

  const addLabel = useCallback((at) => {
    const p = at || center()
    add({ type: 'label', position: { x: p.x - 100, y: p.y - 34 }, style: { width: 200, height: 48 }, data: { text: 'Label', html: 'Label', size: 56, fresh: true } })
  }, [add, center])

  const addArrow = useCallback((at, kind = 'arrow') => {
    const p = at || center()
    const base = { x2: 180, y2: 0, color: '#1c2330', width: 4, head: kind !== 'line' }
    if (kind === 'curve') Object.assign(base, { x2: 180, y2: 40, cx: 40, cy: -90 })
    add({ type: 'arrow', position: { x: p.x - 90, y: p.y }, style: { width: 1, height: 1 }, data: base })
  }, [add, center])

  const onPaneClick = useCallback(
    (e) => {
      if (!tool || tool === 'draw') return
      const at = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      if (tool === 'note') addNote('', at)
      else if (tool === 'code') addCode('', at)
      else if (tool === 'list') addList(at)
      else if (tool === 'label') addLabel(at)
      else addArrow(at, tool)
      setTool(null)
    },
    [tool, screenToFlowPosition, addNote, addCode, addList, addLabel, addArrow],
  )

  // freehand: with the pen armed, press and drag anywhere on the stage to draw
  const drawing = tool === 'draw'
  const onStagePointerDown = (e) => {
    if (!drawing || e.button !== 0) return
    if (e.target.closest('.toolbar, .fit-btn, .pen-panel, .react-flow__controls, .react-flow__minimap, .place-hint')) return
    e.preventDefault()
    const origin = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const id = newId()
    setNodes((all) => [
      ...all.map((x) => ({ ...x, selected: false })),
      { id, type: 'draw', position: origin, style: { width: 1, height: 1 }, data: { points: [[0, 0]], ...penRef.current } },
    ])
    const move = (ev) => {
      const p = screenToFlowPosition({ x: ev.clientX, y: ev.clientY })
      const pt = [Math.round(p.x - origin.x), Math.round(p.y - origin.y)]
      setNodes((all) =>
        all.map((n) => {
          if (n.id !== id) return n
          const prev = n.data.points[n.data.points.length - 1]
          if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 2 / getZoom()) return n
          return { ...n, data: { ...n.data, points: [...n.data.points, pt] } }
        }),
      )
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // paste images (and plain text → note) anywhere on the stage
  useEffect(() => {
    const onCopy = (e) => {
      if (isTyping()) return
      const picked = nodesRef.current.filter((n) => n.selected)
      if (!picked.length) return
      e.preventDefault()
      // marker on the system clipboard so a later paste knows to use the copied elements
      e.clipboardData.setData('text/plain', BOARD_MARK)
      boardClip.current = { items: picked, pastes: 0 }
      toast(`Copied ${picked.length} element${picked.length > 1 ? 's' : ''}`)
    }

    const onPaste = async (e) => {
      if (isTyping()) return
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
          const scale = IMAGE_WIDTH / w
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
        if (looksLikeCode(text)) {
          addCode(text)
          toast('Pasted as a code block')
        }
        else addNote(text)
      }
    }
    window.addEventListener('copy', onCopy)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('copy', onCopy)
      window.removeEventListener('paste', onPaste)
    }
  }, [add, addNote, addCode, center, setNodes])

  // reset images to their natural pixel size (100%): selected ones, or all if none are selected
  const imagesToActualSize = async () => {
    const imgs = nodes.filter((n) => n.type === 'image' && n.data?.imgId)
    const sel = imgs.filter((n) => n.selected)
    const targets = sel.length ? sel : imgs
    if (!targets.length) return toast('No images on the board')
    const sizes = {}
    await Promise.all(targets.map(async (n) => {
      const blob = await getImage(n.data.imgId)
      if (!blob) return
      const bmp = await createImageBitmap(blob)
      sizes[n.id] = { width: bmp.width, height: bmp.height }
      bmp.close?.()
    }))
    setNodes((all) => all.map((n) => (sizes[n.id]
      ? { ...n, width: undefined, height: undefined, measured: undefined, style: { ...n.style, ...sizes[n.id] } }
      : n)))
    toast(`Set ${Object.keys(sizes).length} image(s) to 100%`)
  }

  // drop image files onto the stage
  const onDrop = async (e) => {
    e.preventDefault()
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))
    for (const [i, f] of files.entries()) {
      const { imgId, w, h } = await prepareImage(f)
      const scale = IMAGE_WIDTH / w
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
      if (isTyping() || e.metaKey || e.ctrlKey) return
      const k = e.key.toLowerCase()
      if (k === 'v') setMode('select')
      else if (k === 'h') setMode('hand')
      else if (k === 'n') { e.preventDefault(); setTool((t) => (t === 'note' ? null : 'note')) }
      else if (k === 't') { e.preventDefault(); setTool((t) => (t === 'label' ? null : 'label')) }
      else if (k === 'a') { e.preventDefault(); setTool((t) => (t === 'arrow' ? null : 'arrow')) }
      else if (k === 'f') fitView({ duration: 300, padding: 0.1 })
      else if (k === 'c') { e.preventDefault(); setTool((t) => (t === 'curve' ? null : 'curve')) }
      else if (k === 'l') { e.preventDefault(); setTool((t) => (t === 'line' ? null : 'line')) }
      else if (k === 'd') { e.preventDefault(); setTool((t) => (t === 'draw' ? null : 'draw')) }
      else if (k === 'k') { e.preventDefault(); setTool((t) => (t === 'code' ? null : 'code')) }
      else if (k === 'p') { e.preventDefault(); setTool((t) => (t === 'list' ? null : 'list')) }
      else if (k === 'escape') setTool(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fitView])

  return (
    <div className={`app ${tool ? 'placing' : ''}`} ref={wrap} onDragOver={(e) => e.preventDefault()} onDrop={onDrop} onPointerDown={onStagePointerDown}>
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStart={onNodeDragStart}
        selectionOnDrag={mode === 'select' && !tool}
        onPaneClick={onPaneClick}
        nodesDraggable={!drawing}
        elementsSelectable={!drawing}
        panOnDrag={mode === 'hand' && !drawing ? true : [1, 2]}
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
        <DotGrid gap={48} />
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
        <button className={tool === 'note' ? 'on' : ''} onClick={() => setTool((t) => (t === 'note' ? null : 'note'))} title="Add note (N)">
          <Icon><path d="M4 4h16v11l-5 5H4z" /><path d="M15 20v-5h5" /></Icon>
          <span>Note</span>
        </button>
        <button className={tool === 'list' ? 'on' : ''} onClick={() => setTool((t) => (t === 'list' ? null : 'list'))} title="Add checklist (P)">
          <Icon d="M4 6l2 2 3-3M4 14l2 2 3-3M13 7h7M13 15h7" />
          <span>Checklist</span>
        </button>
        <button className={tool === 'code' ? 'on' : ''} onClick={() => setTool((t) => (t === 'code' ? null : 'code'))} title="Add code block (K)">
          <Icon d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />
          <span>Code</span>
        </button>
        <button className={tool === 'label' ? 'on' : ''} onClick={() => setTool((t) => (t === 'label' ? null : 'label'))} title="Add label (T)">
          <Icon d="M5 6V4h14v2M12 4v16M9 20h6" />
          <span>Label</span>
        </button>
        <button className={tool === 'arrow' ? 'on' : ''} onClick={() => setTool((t) => (t === 'arrow' ? null : 'arrow'))} title="Add arrow (A)">
          <Icon d="M5 19L19 5M9 5h10v10" />
          <span>Arrow</span>
        </button>
        <button className={tool === 'curve' ? 'on' : ''} onClick={() => setTool((t) => (t === 'curve' ? null : 'curve'))} title="Add curved arrow (C)">
          <Icon d="M4 18C4 9 10 5 19 6M15 2l4 4-4 4" />
          <span>Curve</span>
        </button>
        <button className={tool === 'draw' ? 'on' : ''} onClick={() => setTool((t) => (t === 'draw' ? null : 'draw'))} title="Draw (D)">
          <Icon d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" />
          <span>Draw</span>
        </button>
        <button className={tool === 'line' ? 'on' : ''} onClick={() => setTool((t) => (t === 'line' ? null : 'line'))} title="Add line (L)">
          <Icon d="M5 19L19 5" />
          <span>Line</span>
        </button>
        <span className="sep" />
        <button onClick={imagesToActualSize} title="Make images 100% (actual size). Applies to selected images, or all if none selected">
          <Icon><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 15l3-4 3 3 2-2 3 3" /></Icon>
          <span>100%</span>
        </button>
        <span className="sep" />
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
            <p><kbd>⌘</kbd><kbd>V</kbd> paste an image, text or code</p>
            <p><kbd>N</kbd> add a note &nbsp; <kbd>T</kbd> add a label &nbsp; <kbd>A</kbd> arrow &nbsp; <kbd>C</kbd> curve &nbsp; <kbd>L</kbd> line &nbsp; <kbd>D</kbd> draw &nbsp; <kbd>K</kbd> code &nbsp; <kbd>P</kbd> checklist</p>
            <p>Scroll to pan · <kbd>⌘</kbd> scroll or pinch to zoom</p>
          </div>
        </div>
      )}
      <button className="fit-btn" onClick={() => fitView({ duration: 300, padding: 0.1 })} title="Zoom to show everything (F)">
        <Icon d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        Fit view
        <kbd>F</kbd>
      </button>
      {tool && tool !== 'draw' && <div className="place-hint">Click on the stage to place the {{ curve: 'curved arrow', list: 'checklist', code: 'code block' }[tool] || tool} · Esc to cancel</div>}
      {drawing && (
        <div className="pen-panel">
          <span className="pen-title">Drawing</span>
          <ColorPicker value={pen.color} onChange={(c) => setPen((p) => ({ ...p, color: c }))} />
          <span className="menu-sep" />
          {[2, 4, 8].map((wd) => (
            <button key={wd} className={`thick ${wd === pen.width ? 'on' : ''}`} onClick={() => setPen((p) => ({ ...p, width: wd }))} aria-label={`Pen thickness ${wd}`}>
              <i style={{ height: wd }} />
            </button>
          ))}
          <span className="menu-sep" />
          <button className="done" onClick={() => setTool(null)}>Done</button>
        </div>
      )}
      <Toaster theme={theme} position="top-center" offset={72} richColors closeButton />
    </div>
  )
}

function Tabs({ state, setState }) {
  const [editing, setEditing] = useState(null)
  const { tabs, active } = state
  const fileRef = useRef(null)
  const [info, setInfo] = useState(false)

  useEffect(() => {
    if (!info) return
    const onKey = (e) => e.key === 'Escape' && setInfo(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [info])

  const onOpen = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const added = await importSession(file)
      if (added.length) {
        setState({ tabs: [...tabs, ...added], active: added[0].id })
        toast.success(`Opened ${added.length} project${added.length > 1 ? 's' : ''} from file`)
      }
    } catch {
      toast.error('Could not open that file', { description: 'Is it a session saved with Save file?' })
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
    <div className="tabs">
      <div className="tab-list" role="tablist">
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
      </div>
      <div className="tabs-actions">
        <button onClick={async () => {
            await exportSession(state)
            toast.success('Session saved to a file')
          }} title="Save session to a file">Save file</button>
        <button onClick={() => fileRef.current.click()} title="Open a saved session file (adds its projects as new tabs)">Open file</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={onOpen} />
        <button className="info-btn" onClick={() => setInfo(true)} aria-label="About saving and tips" aria-haspopup="dialog" title="About saving and tips">
          !
        </button>
        {info &&
          createPortal(
            <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setInfo(false)}>
              <div className="modal" role="dialog" aria-modal="true" aria-labelledby="info-title">
                <div className="modal-head">
                  <h2 id="info-title">Saving &amp; tips</h2>
                  <button className="modal-x" autoFocus onClick={() => setInfo(false)} aria-label="Close">×</button>
                </div>
                <section>
                  <h3>Saving</h3>
                  <ul>
                    <li>Every change saves to your local storage, so when you refresh it won't be lost.</li>
                    <li>If you want to save your project, use <b>Save file</b> and <b>Open file</b>.</li>
                  </ul>
                </section>
                <section>
                  <h3>Tips</h3>
                  <ul>
                    <li>Hold <kbd>Ctrl</kbd> (or <kbd>Option</kbd> on Mac) and drag an element to duplicate it.</li>
                    <li>Or select an element and press <kbd>⌘C</kbd> then <kbd>⌘V</kbd> (Ctrl on Windows) to duplicate it.</li>
                    <li>Double-click a note, label or code block to edit it.</li>
                  </ul>
                </section>
                <section>
                  <h3>Shortcuts</h3>
                  <dl className="keys">
                    <dt><kbd>V</kbd> <kbd>H</kbd></dt><dd>Select · Hand</dd>
                    <dt><kbd>N</kbd> <kbd>T</kbd> <kbd>P</kbd> <kbd>K</kbd></dt><dd>Note · Label · Checklist · Code</dd>
                    <dt><kbd>A</kbd> <kbd>C</kbd> <kbd>L</kbd> <kbd>D</kbd></dt><dd>Arrow · Curve · Line · Draw</dd>
                    <dt><kbd>F</kbd></dt><dd>Fit view</dd>
                    <dt><kbd>Esc</kbd></dt><dd>Cancel a tool</dd>
                  </dl>
                </section>
              </div>
            </div>,
            document.body,
          )}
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
