import { useReactFlow } from '@xyflow/react'
import ColorPicker from './ColorPicker.jsx'
import { ARROW_COLORS } from './ArrowNode.jsx'

// smooth freehand path through the sampled points (quadratic curves via midpoints)
export function strokePath(pts) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]} ${pts[0][1]}`
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2
    const my = (pts[i][1] + pts[i + 1][1]) / 2
    d += ` Q${pts[i][0]} ${pts[i][1]} ${mx} ${my}`
  }
  const last = pts[pts.length - 1]
  return `${d} L${last[0]} ${last[1]}`
}

// A freehand stroke: 1px anchor at the first point, points stored relative to it.
export default function DrawNode({ id, data, selected }) {
  const { updateNodeData } = useReactFlow()
  const { points = [[0, 0]], color = ARROW_COLORS[0], width = 4 } = data
  const colour = color === ARROW_COLORS[0] ? 'var(--text)' : color
  const d = strokePath(points)

  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  const bw = Math.max(...xs) - x0
  const bh = Math.max(...ys) - y0
  const pad = 30
  const w = bw + pad * 2
  const h = bh + pad * 2

  return (
    <>
      {selected && (
        <div className="arrow-menu nodrag" style={{ left: x0, top: y0 - 52 }}>
          <ColorPicker value={color} onChange={(c) => updateNodeData(id, { color: c })} />
          <span className="menu-sep" />
          {[2, 4, 8].map((wd) => (
            <button key={wd} className={`thick ${wd === width ? 'on' : ''}`} onClick={() => updateNodeData(id, { width: wd })} aria-label={`Thickness ${wd}`}>
              <i style={{ height: wd }} />
            </button>
          ))}
        </div>
      )}
      <svg className="arrow-svg" style={{ left: x0 - pad, top: y0 - pad, width: w, height: h }} viewBox={`${x0 - pad} ${y0 - pad} ${w} ${h}`}>
        {d ? (
          <>
            <path d={d} stroke="transparent" strokeWidth={Math.max(18, width + 14)} fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ pointerEvents: 'stroke' }} />
            <path className="arrow-line" d={d} stroke={colour} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <circle className="arrow-line" cx={points[0][0]} cy={points[0][1]} r={width / 2} fill={colour} style={{ pointerEvents: 'all' }} />
        )}
        {selected && <rect x={x0 - 8} y={y0 - 8} width={bw + 16} height={bh + 16} rx={6} fill="none" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="5 4" style={{ pointerEvents: 'none' }} />}
      </svg>
    </>
  )
}
