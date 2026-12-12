import ColorPicker from './ColorPicker.jsx'

const TEXT_COLORS = ['#16181d', '#ef4444', '#f59e0b', '#16a34a', '#2563eb', '#a855f7', '#ec4899', '#ffffff']

// Formatting bar shown while editing a note/label: applies to the selected text only.
export default function TextFormat({ editorRef, rangeRef }) {
  const run = (cmd, value) => {
    const el = editorRef.current
    if (!el) return
    el.focus()
    const r = rangeRef.current
    if (r) {
      const sel = getSelection()
      sel.removeAllRanges()
      sel.addRange(r)
    }
    document.execCommand('styleWithCSS', false, cmd === 'foreColor') // <b>/<i>/<u> tags for B/I/U, inline colour for colours
    document.execCommand(cmd, false, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }

  return (
    <div
      className="rt-menu nodrag"
      // keep the text selection: only the colour/hex inputs may take focus
      onMouseDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
      }}
    >
      <span className="rt-label">Text</span>
      <button className="fmt b" onClick={() => run('bold')} title="Bold (selected text)">B</button>
      <button className="fmt i" onClick={() => run('italic')} title="Italic (selected text)">I</button>
      <button className="fmt u" onClick={() => run('underline')} title="Underline (selected text)">U</button>
      <span className="menu-sep" />
      <ColorPicker palette={TEXT_COLORS} value="" onChange={(c) => run('foreColor', c)} />
    </div>
  )
}
