import { useEffect, useRef } from 'react'
import { NodeResizer, useReactFlow } from '@xyflow/react'
import ColorPicker from './ColorPicker.jsx'
import { isLight } from '../highlight.js'

export const PAD_COLORS = ['#fffdf5', '#fef3c7', '#dcfce7', '#dbeafe', '#fce7f3', '#1e1e2e']
const uid = () => Math.random().toString(36).slice(2, 8)

// A notepad: title + checkable items. Enter adds an item, Backspace on an empty item removes it.
export default function ChecklistNode({ id, data, selected }) {
  const { updateNodeData } = useReactFlow()
  const items = data.items || []
  const bg = data.color || PAD_COLORS[0]
  const focusId = useRef(null)
  const inputs = useRef({})
  const done = items.filter((i) => i.done).length

  const setItems = (next) => updateNodeData(id, { items: next })

  useEffect(() => {
    if (focusId.current) {
      inputs.current[focusId.current]?.focus()
      focusId.current = null
    }
  })

  const addAfter = (index) => {
    const item = { id: uid(), text: '', done: false }
    focusId.current = item.id
    const next = [...items]
    next.splice(index + 1, 0, item)
    setItems(next)
  }
  const update = (itemId, patch) => setItems(items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)))
  const remove = (itemId, focusPrev) => {
    const idx = items.findIndex((i) => i.id === itemId)
    if (focusPrev && idx > 0) focusId.current = items[idx - 1].id
    setItems(items.filter((i) => i.id !== itemId))
  }

  return (
    <div className={`pad-node ${isLight(bg) ? 'pad-light' : 'pad-dark'}`} style={{ background: bg }}>
      <NodeResizer isVisible={selected} minWidth={200} minHeight={110} />
      {selected && (
        <div className="swatches nodrag">
          <ColorPicker palette={PAD_COLORS} value={bg} onChange={(c) => updateNodeData(id, { color: c })} />
          <span className="menu-sep" />
          <button className="size-btn" onClick={() => setItems(items.filter((i) => !i.done))} title="Remove checked items">
            Clear done
          </button>
        </div>
      )}
      <div className="pad-head">
        <input
          className="pad-title nodrag nowheel"
          value={data.title ?? ''}
          placeholder="Title"
          spellCheck={false}
          onChange={(e) => updateNodeData(id, { title: e.target.value })}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') {
              e.preventDefault()
              if (items.length) inputs.current[items[0].id]?.focus()
              else addAfter(-1)
            }
          }}
        />
        {items.length > 0 && (
          <span className="pad-count" title={`${done} of ${items.length} done`}>
            {done}/{items.length}
          </span>
        )}
      </div>
      {items.length > 0 && (
        <div className="pad-progress">
          <i style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}
      <ul className="pad-list">
        {items.map((it, idx) => (
          <li key={it.id} className={it.done ? 'done' : ''}>
            <input type="checkbox" className="pad-check nodrag" checked={it.done} onChange={(e) => update(it.id, { done: e.target.checked })} aria-label="Done" />
            <input
              ref={(el) => {
                if (el) inputs.current[it.id] = el
                else delete inputs.current[it.id]
              }}
              className="pad-item nodrag nowheel"
              value={it.text}
              placeholder="To do…"
              spellCheck={false}
              onChange={(e) => update(it.id, { text: e.target.value })}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addAfter(idx)
                } else if (e.key === 'Backspace' && !it.text) {
                  e.preventDefault()
                  remove(it.id, true)
                } else if (e.key === 'ArrowDown') inputs.current[items[idx + 1]?.id]?.focus()
                else if (e.key === 'ArrowUp') inputs.current[items[idx - 1]?.id]?.focus()
              }}
            />
            <button className="pad-x nodrag" onClick={() => remove(it.id)} aria-label="Delete item" title="Delete item">
              ×
            </button>
          </li>
        ))}
      </ul>
      <button className="pad-add nodrag" onClick={() => addAfter(items.length - 1)}>
        + Add item
      </button>
    </div>
  )
}
