import { useReactFlow } from '@xyflow/react'
import useEditing from '../useEditing.js'

const SIZES = [16, 24, 36, 56]

// The label grows with its text (no forced wrap) and only wraps past a generous max width.
export default function LabelNode({ id, data, selected }) {
  const { updateNodeData } = useReactFlow()
  const { editing, ref, start, stop } = useEditing(data.fresh)
  const size = data.size || 24
  const text = data.text || ''

  return (
    <div className="label-node" onDoubleClick={start}>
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
