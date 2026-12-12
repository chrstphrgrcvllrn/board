import { useReactFlow } from '@xyflow/react'
import ColorPicker from './ColorPicker.jsx'

export const ARROW_COLORS = ['#1c2330', '#ef4444', '#2563eb', '#16a34a', '#f59e0b']

// Arrows and lines share one node: a 1px anchor at the tail, with an SVG overflowing from it.
// Points are relative to that anchor, so dragging the node moves the whole thing.
//   x2,y2  tip · cx,cy  optional bend (control point) · head  arrowhead on/off
export default function ArrowNode({ id, data, selected }) {
  const { updateNodeData, getZoom } = useReactFlow()
  const { x2 = 180, y2 = 0, cx, cy, color = ARROW_COLORS[0], width = 4, head: showHead = true } = data
  const colour = color === ARROW_COLORS[0] ? 'var(--text)' : color
  const curved = cx !== undefined && cy !== undefined

  // direction at the tip
  const tx = x2 - (curved ? cx : 0)
  const ty = y2 - (curved ? cy : 0)
  const tl = Math.hypot(tx, ty) || 1
  const ux = tx / tl
  const uy = ty / tl
  const headLen = showHead ? Math.min(Math.hypot(x2, y2) * 0.7, 20 + width * 4) : 0
  const ex = x2 - ux * headLen * 0.7
  const ey = y2 - uy * headLen * 0.7
  const hx = x2 - ux * headLen
  const hy = y2 - uy * headLen
  const nx = -uy * headLen * 0.55
  const ny = ux * headLen * 0.55

  const shaft = curved ? `M0 0 Q${cx} ${cy} ${ex} ${ey}` : `M0 0 L${ex} ${ey}`
  const full = curved ? `M0 0 Q${cx} ${cy} ${x2} ${y2}` : `M0 0 L${x2} ${y2}`
  // midpoint of the curve (or of the straight line): the "bend" handle
  const mx = curved ? 0.5 * cx + 0.25 * x2 : x2 / 2
  const my = curved ? 0.5 * cy + 0.25 * y2 : y2 / 2

  const track = (e, onMove) => {
    e.stopPropagation()
    e.preventDefault()
    const x0 = e.clientX
    const y0 = e.clientY
    const move = (ev) => {
      const z = getZoom()
      onMove((ev.clientX - x0) / z, (ev.clientY - y0) / z)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const dragTip = (e) => track(e, (dx, dy) => updateNodeData(id, { x2: Math.round(x2 + dx), y2: Math.round(y2 + dy) }))

  // dragging the midpoint handle bends the line; the curve follows the handle
  const dragBend = (e) =>
    track(e, (dx, dy) => {
      const tx2 = mx + dx
      const ty2 = my + dy
      updateNodeData(id, { cx: Math.round(2 * tx2 - 0.5 * x2), cy: Math.round(2 * ty2 - 0.5 * y2) })
    })

  const xs = [0, x2, curved ? cx : 0]
  const ys = [0, y2, curved ? cy : 0]
  const pad = 40
  const minX = Math.min(...xs) - pad
  const minY = Math.min(...ys) - pad
  const w = Math.max(...xs) - Math.min(...xs) + pad * 2
  const h = Math.max(...ys) - Math.min(...ys) + pad * 2

  return (
    <>
      {selected && (
        <div className="arrow-menu nodrag" style={{ left: Math.min(...xs), top: Math.min(...ys) - 52 }}>
          <ColorPicker value={color} onChange={(c) => updateNodeData(id, { color: c })} />
          <span className="menu-sep" />
          {[2, 4, 8].map((wd) => (
            <button key={wd} className={`thick ${wd === width ? 'on' : ''}`} onClick={() => updateNodeData(id, { width: wd })} aria-label={`Thickness ${wd}`}>
              <i style={{ height: wd }} />
            </button>
          ))}
          <span className="menu-sep" />
          <button className={`txt ${showHead ? 'on' : ''}`} onClick={() => updateNodeData(id, { head: !showHead })} title="Toggle arrowhead">
            ➤
          </button>
          {curved && (
            <button className="txt" onClick={() => updateNodeData(id, { cx: undefined, cy: undefined })} title="Straighten">
              ⁄
            </button>
          )}
        </div>
      )}
      <svg className="arrow-svg" style={{ left: minX, top: minY, width: w, height: h }} viewBox={`${minX} ${minY} ${w} ${h}`}>
        {/* fat invisible stroke = easy to grab */}
        <path d={full} stroke="transparent" strokeWidth={Math.max(18, width + 14)} fill="none" style={{ pointerEvents: 'stroke' }} />
        <path className="arrow-line" d={shaft} stroke={colour} strokeWidth={width} strokeLinecap="round" fill="none" />
        {showHead && (
          <path
            className="arrow-head"
            d={`M${x2} ${y2} L${hx + nx} ${hy + ny} L${hx - nx} ${hy - ny} Z`}
            fill={colour}
            stroke={colour}
            strokeWidth={width / 2 + 1}
            strokeLinejoin="round"
          />
        )}
        {selected && (
          <>
            <circle className="arrow-handle" cx={0} cy={0} r={6} style={{ pointerEvents: 'none' }} />
            <circle className="arrow-handle nodrag" cx={x2} cy={y2} r={7} onPointerDown={dragTip} style={{ pointerEvents: 'all', cursor: 'crosshair' }} />
            <circle
              className="arrow-handle bend nodrag"
              cx={mx}
              cy={my}
              r={6}
              onPointerDown={dragBend}
              onDoubleClick={() => updateNodeData(id, { cx: undefined, cy: undefined })}
              style={{ pointerEvents: 'all', cursor: 'move' }}
            />
          </>
        )}
      </svg>
    </>
  )
}
