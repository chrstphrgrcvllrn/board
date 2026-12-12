// Tiny rich-text helpers: keep only a safe subset of HTML (bold/italic/underline, colours, line breaks).
const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'SPAN', 'BR', 'DIV', 'P', 'FONT'])
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s,.%/]+\))$/i
const WEIGHTS = new Set(['bold', 'bolder', '700', '600', '800', '900'])

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const textToHtml = (text = '') => escape(text).replace(/\n/g, '<br>')

export function sanitize(html = '') {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  const out = document.createElement('div')
  const walk = (src, dst) => {
    for (const n of src.childNodes) {
      if (n.nodeType === 3) {
        dst.appendChild(document.createTextNode(n.nodeValue))
      } else if (n.nodeType === 1) {
        const tag = n.tagName
        if (['SCRIPT', 'STYLE'].includes(tag)) continue
        if (!ALLOWED.has(tag)) {
          walk(n, dst)
          continue
        }
        if (tag === 'BR') {
          dst.appendChild(document.createElement('br'))
          continue
        }
        const el = document.createElement(tag === 'FONT' ? 'span' : tag.toLowerCase())
        const color = tag === 'FONT' ? n.getAttribute('color') : n.style?.color
        if (color && COLOR.test(color.trim())) el.style.color = color.trim()
        if (n.style?.fontWeight && WEIGHTS.has(n.style.fontWeight)) el.style.fontWeight = '700'
        if (n.style?.fontStyle === 'italic') el.style.fontStyle = 'italic'
        if (n.style?.textDecorationLine === 'underline' || n.style?.textDecoration?.includes('underline')) el.style.textDecoration = 'underline'
        walk(n, el)
        dst.appendChild(el)
      }
    }
  }
  walk(doc.body, out)
  return out.innerHTML
}

const URL_RE = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi
const TRAIL = /[.,;:!?)\]}]+$/

// For display only: wrap URLs found in text in clickable links.
export function linkify(html) {
  const root = document.createElement('div')
  root.innerHTML = html
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const texts = []
  while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('a')) texts.push(walker.currentNode)
  for (const t of texts) {
    const parts = t.nodeValue.split(URL_RE)
    if (parts.length < 2) continue
    const frag = document.createDocumentFragment()
    parts.forEach((part, i) => {
      if (i % 2 === 0) {
        if (part) frag.appendChild(document.createTextNode(part))
        return
      }
      const trail = TRAIL.exec(part)?.[0] || ''
      const url = trail ? part.slice(0, -trail.length) : part
      const a = document.createElement('a')
      a.textContent = url
      a.href = /^https?:/i.test(url) ? url : `https://${url}`
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.className = 'nodrag'
      frag.appendChild(a)
      if (trail) frag.appendChild(document.createTextNode(trail))
    })
    t.replaceWith(frag)
  }
  return root.innerHTML
}
