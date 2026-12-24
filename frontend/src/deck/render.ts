// Turns Anki's note fields and card layouts into the HTML of a card.
export type NoteType = { cloze: boolean; css: string; fields: string[]; templates: { front: string; back: string }[] }

const has = (html: string) => /<(img|audio|video|svg|object)\b|\[sound:/i.test(html) || html.replace(/<[^>]*>|&nbsp;/g, '').trim() !== ''
const more = (label: string, html: string) => `<details><summary>${label}</summary>${html}</details>`

export function renderCard(type: NoteType, ord: number, values: string[]): { front: string; back: string } {
  const f = new Map(type.fields.map((name, i) => [name, values[i] || '']))
  const tpl = type.templates[type.cloze ? 0 : ord]
  if (!tpl) return { front: '', back: '' }
  const fill = (html: string, back: boolean, front: string) => {
    let prev
    do {
      prev = html
      html = html.replace(/\{\{([#^])([^}]+)\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\2\}\}/g, (_, s, name: string, inner) => {
        const c = /^c(\d+)$/.exec(name.trim()) // {{#c1}}: only on the first blank's card
        const on = c && !f.has(c[0]) ? Number(c[1]) === ord + 1 : has(f.get(name.trim()) || '')
        return on === (s === '#') ? inner : ''
      })
    } while (html !== prev)
    return html.replace(/\{\{([^}]+)\}\}/g, (_, x: string) => {
      const parts = x.trim().split(':'), name = parts.pop()!.trim(), filters = parts.map((p) => p.trim())
      if (name === 'FrontSide') return front
      const v = f.get(name) ?? ''
      if (filters.includes('type') && !back) return ''
      if (filters.includes('hint')) return has(v) ? more(name, v) : ''
      return filters.some((p) => p.startsWith('cloze')) ? cloze(v, ord + 1, back) : v
    })
  }
  const front = fill(tpl.front, false, '')
  return { front, back: fill(tpl.back, true, front) }
}

/** {{c1::answer::hint}}, also blanks inside blanks. */
function cloze(html: string, n: number, back: boolean): string {
  let prev
  do {
    prev = html
    html = html.replace(/\{\{c([\d,]+)::((?:(?!\{\{c[\d,]+::)[\s\S])*?)\}\}/g, (_, c: string, inner: string) => {
      const cut = inner.indexOf('::')
      const answer = cut < 0 ? inner : inner.slice(0, cut), hint = cut < 0 ? '...' : inner.slice(cut + 2)
      return !c.split(',').includes(String(n)) ? answer : `<span class="cloze">${back ? answer : `[${hint}]`}</span>`
    })
  } while (html !== prev)
  return html
}

/** Files a piece of card HTML needs, spelled as the deck's own media list spells them. */
export function mediaNames(html: string): { files: string[]; web: string[] } {
  const files = new Set<string>(), web = new Set<string>()
  const take = (raw: string) => {
    const name = cleanName(raw)
    if (/^https?:\/\//i.test(name) || name.startsWith('//')) web.add(name)
    else if (name && !name.startsWith('data:')) files.add(name)
  }
  for (const m of html.matchAll(/<(?:img|audio|video|source|image|object)\b[^>]*?\s(?:src|xlink:href|href|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) take(m[1] ?? m[2] ?? m[3])
  for (const m of html.matchAll(/\[sound:([^\]]+)\]/g)) take(m[1])
  return { files: [...files], web: [...web] }
}

export function cleanName(raw: string): string {
  let s = raw.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim()
  if (!/^https?:/i.test(s)) try { s = decodeURIComponent(s) } catch { /* a name with a plain % in it */ }
  return s.normalize('NFC')
}
