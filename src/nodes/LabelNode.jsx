import { useRef } from 'react'
import { useReactFlow } from '@xyflow/react'
import ColorPicker, { PALETTE } from './ColorPicker.jsx'
import RichText, { useOutsideStop } from './RichText.jsx'
import TextFormat from './TextFormat.jsx'
import useEditing from '../useEditing.js'
import { sanitize, textToHtml } from '../rich.js'

const SIZES = [16, 24, 36, 56]

// The label grows with its text (no forced wrap) and only wraps past a generous max width.
export default function LabelNode({ id, data, selected }) {
  const { updateNodeData, getZoom } = useReactFlow()
  const { editing, start, stop } = useEditing(data.fresh)
  const box = useRef(null)
  const editor = useRef(null)
  const range = useRef(null)
  const size = data.size || 24
  const html = data.html ?? textToHtml(data.text)
  const ink = data.color && data.color !== PALETTE[0] ? data.color : undefined

  const finish = () => {
    stop()
    if (data.fresh) updateNodeData(id, { fresh: false })
  }
  useOutsideStop(editing, box, finish)

  // drag a handle to set a fixed width and/or a minimum height; double-click a handle to reset that axis
  const startResize = (axis) => (e) => {
    e.stopPropagation()
    e.preventDefault()
    const x0 = e.clientX
    const y0 = e.clientY
    const rect = box.current.getBoundingClientRect()
    const w0 = rect.width / getZoom()
    const h0 = rect.height / getZoom()
    const move = (ev) => {
      const z = getZoom()
      const patch = {}
      if (axis !== 'y') patch.width = Math.max(60, Math.round(w0 + (ev.clientX - x0) / z))
      if (axis !== 'x') patch.height = Math.max(20, Math.round(h0 + (ev.clientY - y0) / z))
      updateNodeData(id, patch)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const reset = (patch) => (e) => {
    e.stopPropagation()
    updateNodeData(id, patch)
  }

  return (
    <div
      ref={box}
      className="label-node"
      onDoubleClick={start}
      style={{ ...(data.width ? { width: data.width, maxWidth: 'none' } : null), ...(data.height ? { minHeight: data.height } : null) }}
    >
      {selected && (
        <>
          <div className="label-resize nodrag" onPointerDown={startResize('x')} onDoubleClick={reset({ width: undefined })} title="Drag to set width · double-click for auto" />
          <div className="label-resize-y nodrag" onPointerDown={startResize('y')} onDoubleClick={reset({ height: undefined })} title="Drag to set height · double-click for auto" />
          <div className="label-resize-xy nodrag" onPointerDown={startResize('xy')} onDoubleClick={reset({ width: undefined, height: undefined })} title="Drag to resize · double-click for auto" />
        </>
      )}
      {editing && <TextFormat editorRef={editor} rangeRef={range} />}
      {selected && (
        <div className="sizes nodrag">
          {SIZES.map((s) => (
            <button key={s} className={s === size ? 'on' : ''} onClick={() => updateNodeData(id, { size: s })}>
              {s}
            </button>
          ))}
          <span className="menu-sep" />
          <ColorPicker value={data.color || PALETTE[0]} onChange={(c) => updateNodeData(id, { color: c })} />
        </div>
      )}
      {/* hidden mirror: gives the label its auto width/height */}
      <div className="label-sizer" style={{ fontSize: size }} aria-hidden dangerouslySetInnerHTML={{ __html: (sanitize(html) || 'Label') + '​' }} />
      <RichText
        html={html}
        editing={editing}
        editorRef={editor}
        rangeRef={range}
        className="label-rt"
        placeholder="Label"
        style={{ fontSize: size, color: ink }}
        onChange={(h, text) => updateNodeData(id, { html: h, text })}
        onEscape={finish}
      />
    </div>
  )
}
