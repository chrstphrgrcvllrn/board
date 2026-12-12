import { useEffect, useRef, useState } from 'react'

// Drag by default; double-click (or a freshly added node) enters text editing.
export default function useEditing(fresh) {
  const [editing, setEditing] = useState(!!fresh)
  const ref = useRef(null)
  useEffect(() => {
    if (editing && ref.current) {
      ref.current.focus()
      ref.current.setSelectionRange(ref.current.value.length, ref.current.value.length)
    }
  }, [editing])
  return {
    editing,
    ref,
    start: () => setEditing(true),
    stop: () => setEditing(false),
  }
}
