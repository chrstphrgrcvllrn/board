import { useEffect, useState } from 'react'

export const PALETTE = ['#1c2330', '#ef4444', '#f59e0b', '#16a34a', '#2563eb', '#a855f7', '#ec4899', '#ffffff']

// "#abc" / "abc" / "#aabbcc" / "aabbcc" -> "#aabbcc" (or null)
export function parseHex(raw) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw.trim())
  if (!m) return null
  let h = m[1].toLowerCase()
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  return `#${h}`
}

// swatches + custom colour wheel + a field to paste a hex code.
// With the default palette the first swatch follows the theme (dark ink / light ink).
export default function ColorPicker({ value, onChange, palette = PALETTE, className = '' }) {
  const themed = palette === PALETTE
  const custom = !!value && !palette.includes(value)
  const shown = custom ? value : ''
  const [draft, setDraft] = useState(shown)
  useEffect(() => setDraft(shown), [shown])

  const commit = (raw) => {
    setDraft(raw)
    // apply as soon as 6 digits are in; shorter codes apply on Enter or paste
    if (/^#?[0-9a-f]{6}$/i.test(raw.trim())) onChange(parseHex(raw))
  }

  return (
    <span className={`color-picker ${className}`}>
      {palette.map((c) => (
        <button
          key={c}
          className={c === value ? 'on' : ''}
          style={{ background: themed && c === palette[0] ? 'var(--text)' : c }}
          onClick={() => onChange(c)}
          aria-label={`Colour ${c}`}
        />
      ))}
      <label className={`custom ${custom ? 'on' : ''}`} title="Pick any colour" style={custom ? { background: value } : undefined}>
        <input type="color" value={custom ? value : '#2563eb'} onChange={(e) => onChange(e.target.value)} />
      </label>
      <input
        className="hex nodrag nowheel"
        value={draft}
        placeholder="#hex"
        maxLength={7}
        spellCheck={false}
        title="Paste a colour code, e.g. #ff6b6b"
        aria-label="Colour code"
        onChange={(e) => commit(e.target.value)}
        onPaste={(e) => {
          e.stopPropagation()
          const t = e.clipboardData.getData('text')
          const hex = parseHex(t)
          if (hex) {
            e.preventDefault()
            setDraft(hex)
            onChange(hex)
          }
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') {
            const hex = parseHex(draft)
            if (hex) onChange(hex)
          }
        }}
        onBlur={() => setDraft(shown)}
      />
    </span>
  )
}
