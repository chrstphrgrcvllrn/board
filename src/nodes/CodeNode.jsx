import { useState } from 'react'
import { toast } from 'sonner'
import { NodeResizer, useReactFlow } from '@xyflow/react'
import ColorPicker from './ColorPicker.jsx'
import useEditing from '../useEditing.js'
import { isLight, tokenize } from '../highlight.js'

export const CODE_BGS = ['#0f172a', '#1e1e2e', '#0b3d2e', '#ffffff', '#f1f5f9', '#fef3c7']
const SIZES = [14, 17, 20, 24]
// blocks made before the larger scale stored size in `size`; bump them one step
const OLD_SCALE = { 12: 14, 14: 17, 17: 20, 22: 24 }

export default function CodeNode({ id, data, selected }) {
  const { updateNodeData } = useReactFlow()
  const { editing, ref, start, stop } = useEditing(data.fresh)
  const [copied, setCopied] = useState(false)
  const bg = data.bg || CODE_BGS[0]
  const size = data.fs || OLD_SCALE[data.size] || 17
  const code = data.code || ''

  const copy = async (e) => {
    e.stopPropagation()
    await navigator.clipboard?.writeText(code)
    toast.success('Code copied to clipboard')
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  return (
    <div className={`code-node ${isLight(bg) ? 'code-light' : 'code-dark'}`} style={{ background: bg, fontSize: size }} onDoubleClick={start}>
      <NodeResizer isVisible={selected} minWidth={140} minHeight={60} />
      {selected && (
        <div className="swatches nodrag">
          {SIZES.map((s) => (
            <button key={s} className={`size-btn ${s === size ? 'on' : ''}`} onClick={() => updateNodeData(id, { fs: s })}>
              {s}
            </button>
          ))}
          <span className="menu-sep" />
          <ColorPicker palette={CODE_BGS} value={bg} onChange={(c) => updateNodeData(id, { bg: c })} />
        </div>
      )}
      {editing ? (
        <textarea
          ref={ref}
          className="code-edit nodrag nowheel"
          value={code}
          spellCheck={false}
          placeholder=".copy-legal {&#10;  width: 30vw;&#10;}"
          onChange={(e) => updateNodeData(id, { code: e.target.value })}
          onBlur={() => {
            stop()
            if (data.fresh) updateNodeData(id, { fresh: false })
          }}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Escape') e.target.blur()
            if (e.key === 'Tab') {
              e.preventDefault()
              const t = e.target
              const s = t.selectionStart
              updateNodeData(id, { code: code.slice(0, s) + '  ' + code.slice(t.selectionEnd) })
              requestAnimationFrame(() => t.setSelectionRange(s + 2, s + 2))
            }
          }}
        />
      ) : (
        <>
          <pre className="code-view">
            {code ? (
              tokenize(code).map((tk, i) =>
                tk.t === 'color' ? (
                  <span key={i} className="tok-color">
                    <i className="swatch-dot" style={{ background: tk.v }} />
                    {tk.v}
                  </span>
                ) : (
                  <span key={i} className={`tok-${tk.t}`}>{tk.v}</span>
                ),
              )
            ) : (
              <span className="tok-comment">Double-click to add code…</span>
            )}
          </pre>
          {code && (
            <button className={`code-copy nodrag ${copied ? 'done' : ''}`} onClick={copy} title={copied ? 'Copied!' : 'Copy to clipboard'} aria-label="Copy code to clipboard">
              {copied ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 012-2h9" /></svg>
              )}
            </button>
          )}
        </>
      )}
    </div>
  )
}
