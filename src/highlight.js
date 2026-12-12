// Small, language-agnostic highlighter (good for CSS, also fine for JS/HTML snippets).
const RULES = [
  ['comment', String.raw`\/\*[\s\S]*?\*\/|\/\/[^\n]*|<!--[\s\S]*?-->`],
  ['string', String.raw`"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|` + '`(?:\\\\.|[^`\\\\])*`'],
  ['tag', String.raw`<\/?[A-Za-z][\w-]*|\/?>`],
  ['color', String.raw`#[0-9a-fA-F]{3,8}\b`],
  ['number', String.raw`-?\d*\.?\d+(?:px|em|rem|vh|vw|vmin|vmax|ch|pt|%|s|ms|deg|fr)?\b|-?\d+%`],
  ['selector', String.raw`[.#][A-Za-z_-][\w-]*|::?[a-z-]+(?:\([^)]*\))?|@[a-z-]+`],
  ['keyword', String.raw`\b(?:const|let|var|function|return|if|else|for|while|import|from|export|default|class|new|true|false|null|undefined|async|await|important|none|auto|inherit|initial)\b`],
  ['prop', String.raw`-{0,2}[A-Za-z][\w-]*(?=\s*:)`],
]
const RE = new RegExp(RULES.map(([n, p]) => `(?<${n}>${p})`).join('|'), 'g')

export function tokenize(code = '') {
  const out = []
  let last = 0
  for (const m of code.matchAll(RE)) {
    if (m.index > last) out.push({ t: 'plain', v: code.slice(last, m.index) })
    const type = Object.keys(m.groups).find((k) => m.groups[k] !== undefined)
    out.push({ t: type, v: m[0] })
    last = m.index + m[0].length
  }
  if (last < code.length) out.push({ t: 'plain', v: code.slice(last) })
  return out
}

export function looksLikeCode(text = '') {
  const t = text.trim()
  if (!t || /^(https?:\/\/|www\.)\S+$/i.test(t)) return false
  if (/\{[^}]*[:;][^}]*\}/.test(t)) return true // css-ish rule
  if (/^<\/?[a-z][\s\S]*>/i.test(t) && /<\/[a-z]|\/>/i.test(t)) return true // html-ish
  if (/\b(const|let|var|function|import|export|return)\b[\s\S]*[=;({]/.test(t) || /=>/.test(t)) return true
  if (t.includes('\n') && (t.match(/[{};]/g) || []).length >= 3) return true
  return false
}

export function isLight(hex = '#0f172a') {
  const h = hex.replace('#', '')
  const f = h.length === 3 ? [...h].map((c) => c + c).join('') : h
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16))
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6
}
