import { useRef } from 'react'
import { useReactFlow } from '@xyflow/react'
import useEditing from '../useEditing.js'

const SIZES = [16, 24, 36, 56]

// The label grows with its text (no forced wrap) and only wraps past a generous max width.
export default function LabelNode({ id, data, selected }) {
  const { updateNodeData, getZoom } = useReactFlow()
  const box = useRef(null)
  const { editing, ref, start, stop } = useEditing(data.fresh)
  const size = data.size || 24
  const text = data.text || ''

  // drag the right-edge handle to set a fixed width (text then wraps); double-click it to go back to auto
  const startResize = (e) => {
    e.stopPropagation()
    e.preventDefault()
    const x0 = e.clientX
    const w0 = box.current.getBoundingClientRect().width / getZoom()
    const move = (ev) => updateNodeData(id, { width: Math.max(60, Math.round(w0 + (ev.clientX - x0) / getZoom())) })
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div
      ref={box}
      className="label-node"
      onDoubleClick={start}
      style={data.width ? { width: data.width, maxWidth: 'none' } : undefined}
    >
      {selected && (
        <div
          className="label-resize nodrag"
          onPointerDown={startResize}
          onDoubleClick={(e) => {
            e.stopPropagation()
            updateNodeData(id, { width: undefined })
          }}
          title="Drag to set width · double-click for auto"
        />
      )}
      {selected && (
        <div className="sizes nodrag">
          {SIZES.map((s) => (
            <button key={s} className={s === size ? 'on' : ''} onClick={() => updateNodeData(id, { size: s })}>
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="label-sizer" style={{ fontSize: size }} aria-hidden>
        {text || 'Label'}
        {'​'}
      </div>
      <textarea
        ref={ref}
        readOnly={!editing}
        onBlur={() => {
          stop()
          if (data.fresh) updateNodeData(id, { fresh: false })
        }}
        className={editing ? 'nodrag nowheel editing' : ''}
        style={{ fontSize: size }}
        value={text}
        placeholder="Label"
        rows={1}
        onChange={(e) => updateNodeData(id, { text: e.target.value })}
      />
    </div>
  )
}
