export const PALETTE = ['#1c2330', '#ef4444', '#f59e0b', '#16a34a', '#2563eb', '#a855f7', '#ec4899', '#ffffff']

// swatches + a custom colour input. The first swatch follows the theme (dark ink / light ink).
export default function ColorPicker({ value, onChange, className = '' }) {
  const custom = !PALETTE.includes(value)
  return (
    <span className={`color-picker ${className}`}>
      {PALETTE.map((c) => (
        <button
          key={c}
          className={c === value ? 'on' : ''}
          style={{ background: c === PALETTE[0] ? 'var(--text)' : c }}
          onClick={() => onChange(c)}
          aria-label={`Colour ${c}`}
        />
      ))}
      <label className={`custom ${custom ? 'on' : ''}`} title="Custom colour" style={custom ? { background: value } : undefined}>
        <input type="color" value={custom ? value : '#2563eb'} onChange={(e) => onChange(e.target.value)} />
      </label>
    </span>
  )
}
