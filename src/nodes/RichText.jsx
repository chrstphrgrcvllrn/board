import { useEffect, useLayoutEffect, useRef } from 'react'
import { linkify, sanitize } from '../rich.js'

// Click outside the node (and its menus) ends editing.
export function useOutsideStop(editing, rootRef, stop) {
  const latest = useRef(stop)
  latest.current = stop
  useEffect(() => {
    if (!editing) return
    const down = (e) => {
      if (!rootRef.current?.contains(e.target)) latest.current()
    }
    document.addEventListener('pointerdown', down, true)
    return () => document.removeEventListener('pointerdown', down, true)
  }, [editing, rootRef])
}

// Rich-text box. Not editing: shows formatted text with clickable links. Editing: a contentEditable.
export default function RichText({ html, editing, editorRef, rangeRef, onChange, onEscape, className = '', style, placeholder }) {
  const local = useRef(null)
  const el = editorRef || local

  // while editing the DOM is the source of truth, so only reset it when editing starts/stops (or html changes when idle)
  useLayoutEffect(() => {
    const node = el.current
    if (!node) return
    node.innerHTML = editing ? sanitize(html) : linkify(sanitize(html))
    if (editing) {
      node.focus()
      const r = document.createRange()
      r.selectNodeContents(node)
      r.collapse(false)
      const sel = getSelection()
      sel.removeAllRanges()
      sel.addRange(r)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, editing ? null : html])

  // remember the last selection inside the editor so toolbar buttons can format it
  useEffect(() => {
    if (!editing) return
    const save = () => {
      const sel = getSelection()
      if (sel.rangeCount && el.current?.contains(sel.anchorNode) && rangeRef) rangeRef.current = sel.getRangeAt(0).cloneRange()
    }
    document.addEventListener('selectionchange', save)
    return () => document.removeEventListener('selectionchange', save)
  }, [editing, el, rangeRef])

  const emit = () => {
    const node = el.current
    if (!node.textContent) node.innerHTML = ''
    onChange(sanitize(node.innerHTML), node.innerText)
  }

  return (
    <div
      ref={el}
      className={`rt ${className} ${editing ? 'nodrag nowheel editing' : ''}`}
      style={style}
      contentEditable={editing}
      suppressContentEditableWarning
      spellCheck={false}
      data-placeholder={placeholder}
      onInput={emit}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') onEscape()
      }}
      onPaste={(e) => {
        // paste as plain text (keeps pasted styles out of the board)
        e.preventDefault()
        e.stopPropagation()
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
      }}
      onDoubleClick={(e) => {
        if (e.target.closest?.('a')) e.stopPropagation()
      }}
    />
  )
}
