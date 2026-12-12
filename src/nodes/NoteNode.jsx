import { useRef } from 'react'
import { NodeResizer, useReactFlow } from '@xyflow/react'
import ColorPicker from './ColorPicker.jsx'
import RichText, { useOutsideStop } from './RichText.jsx'
import TextFormat from './TextFormat.jsx'
import useEditing from '../useEditing.js'
import { textToHtml } from '../rich.js'

export const NOTE_COLORS = ['#ffd43b', '#ff8fa3', '#69db7c', '#4dabf7', '#b197fc', '#ffa94d']

// older saved notes used pastel colours; upgrade them to the vivid palette
const LEGACY = {
  '#fde68a': NOTE_COLORS[0],
  '#fecaca': NOTE_COLORS[1],
  '#bbf7d0': NOTE_COLORS[2],
  '#bfdbfe': NOTE_COLORS[3],
  '#e9d5ff': NOTE_COLORS[4],
  '#fed7aa': NOTE_COLORS[5],
}

export default function NoteNode({ id, data, selected }) {
  const { updateNodeData } = useReactFlow()
  const { editing, start, stop } = useEditing(data.fresh)
  const root = useRef(null)
  const editor = useRef(null)
  const range = useRef(null)
  const bg = LEGACY[data.color] || data.color || NOTE_COLORS[0]

  const finish = () => {
    stop()
    if (data.fresh) updateNodeData(id, { fresh: false })
  }
  useOutsideStop(editing, root, finish)

  return (
    <div ref={root} className="note-node" onDoubleClick={start} style={{ background: bg }}>
      <NodeResizer isVisible={selected} minWidth={120} minHeight={100} />
      {editing && <TextFormat editorRef={editor} rangeRef={range} />}
      {selected && (
        <div className="swatches nodrag">
          <ColorPicker palette={NOTE_COLORS} value={bg} onChange={(c) => updateNodeData(id, { color: c })} />
          <span className="menu-sep" />
          <button
            className={`bold-btn ${data.bold ? 'on' : ''}`}
            onClick={() => updateNodeData(id, { bold: !data.bold })}
            title={data.bold ? 'Whole note bold (click for regular)' : 'Whole note regular (click for bold)'}
            aria-label="Toggle bold for the whole note"
            aria-pressed={!!data.bold}
          >
            B
          </button>
        </div>
      )}
      <RichText
        html={data.html ?? textToHtml(data.text)}
        editing={editing}
        editorRef={editor}
        rangeRef={range}
        className="note-rt"
        placeholder="Write a note…"
        style={{ fontWeight: data.bold ? 700 : 400 }}
        onChange={(html, text) => updateNodeData(id, { html, text })}
        onEscape={finish}
      />
    </div>
  )
}
