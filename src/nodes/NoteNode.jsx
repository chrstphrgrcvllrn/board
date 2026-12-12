import { NodeResizer, useReactFlow } from '@xyflow/react'
import useEditing from '../useEditing.js'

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
  const { editing, ref, start, stop } = useEditing(data.fresh)
  return (
    <div className="note-node" onDoubleClick={start} style={{ background: LEGACY[data.color] || data.color || NOTE_COLORS[0] }}>
      <NodeResizer isVisible={selected} minWidth={120} minHeight={100} />
      {selected && (
        <div className="swatches nodrag">
          {NOTE_COLORS.map((c) => (
            <button
              key={c}
              className={c === (LEGACY[data.color] || data.color) ? 'on' : ''}
              style={{ background: c }}
              onClick={() => updateNodeData(id, { color: c })}
            />
          ))}
        </div>
      )}
      <textarea
        ref={ref}
        readOnly={!editing}
        onBlur={() => { stop(); if (data.fresh) updateNodeData(id, { fresh: false }) }}
        className={editing ? 'nodrag nowheel editing' : ''}
        value={data.text || ''}
        placeholder="Write a note…"
        onChange={(e) => updateNodeData(id, { text: e.target.value })}
      />
    </div>
  )
}
