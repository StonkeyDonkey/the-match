// Builds a card that is complete before it is shown: every picture is loaded first.
import { cleanName } from './render.ts'
import { readCard, readMedia, type Deck } from './library'

export type Ready = { front: string; back: string; css: string; release: () => void }

export async function prepareCard(deck: Deck, k: number): Promise<Ready> {
  const card = await readCard(deck, k)
  const urls = new Map<string, Promise<string | null>>()
  const urlOf = (name: string) => {
    let u = urls.get(name)
    if (!u) urls.set(name, u = readMedia(deck, name).then((b) => b && URL.createObjectURL(b)))
    return u
  }
  const [front, back] = await Promise.all([build(card.front, urlOf), build(card.back, urlOf)])
  return { front, back, css: layoutOnly(card.css), release: () => urls.forEach((u) => u.then((x) => x && URL.revokeObjectURL(x))) }
}

const loads = (url: string) => new Promise<boolean>((resolve) => {
  const img = new Image()
  img.onload = () => resolve(true)
  img.onerror = () => resolve(false)
  img.src = url
})

async function build(html: string, urlOf: (name: string) => Promise<string | null>): Promise<string> {
  // A parsed copy runs no scripts and loads nothing by itself.
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script, style, link, meta, base, iframe, object, embed, form, input, textarea').forEach((x) => x.remove())
  tidy(doc)
  openHidden(doc)
  // Last, because openHidden finds buttons by their onclick. The frame's policy blocks scripts as well.
  for (const el of doc.querySelectorAll('*')) for (const a of [...el.attributes]) if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name)
  sounds(doc)
  await Promise.all([...doc.querySelectorAll<HTMLElement>('img, audio, video, source')].map(async (el) => {
    const src = cleanName(el.getAttribute('src') || '')
    if (!src) return
    if (src.startsWith('data:')) return
    const web = /^(https?:)?\/\//i.test(src), url = web ? src.replace(/^(http:)?\/\//i, 'https://') : await urlOf(src)
    const picture = el.tagName === 'IMG'
    if (url && (!picture || await loads(url))) { el.setAttribute('src', url); el.removeAttribute('srcset'); el.removeAttribute('loading'); return }
    const note = doc.createElement('div')
    note.className = 'no-picture'
    note.textContent = web ? 'This picture is on a website. Connect to the internet to see it.' : 'This file is missing or damaged in the deck itself.'
    el.replaceWith(note)
  }))
  return doc.body.innerHTML
}

/** [sound:name.mp3] becomes a player. */
function sounds(doc: Document) {
  const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT), texts: Text[] = []
  while (walk.nextNode()) if (walk.currentNode.nodeValue!.includes('[sound:')) texts.push(walk.currentNode as Text)
  for (const t of texts) t.replaceWith(...t.nodeValue!.split(/(\[sound:[^\]]+\])/).map((part) => {
    const m = /^\[sound:([^\]]+)\]$/.exec(part)
    if (!m) return part
    const a = doc.createElement(/\.(mp4|webm|mov)$/i.test(m[1]) ? 'video' : 'audio')
    a.controls = true
    a.setAttribute('playsinline', '')
    a.setAttribute('src', m[1])
    return a
  }))
}

/**
 * AnKing-style cards hide extra notes and pictures behind buttons that need a script. Scripts never
 * run here, so each hidden box becomes a section that opens by itself.
 */
function openHidden(doc: Document) {
  for (const box of doc.querySelectorAll<HTMLElement>('[hidden], [style*="display"]')) {
    if (!box.hidden && !/display\s*:\s*none/i.test(box.getAttribute('style') || '')) continue
    const group = box.closest('[data-name]')
    const before = box.previousElementSibling
    const button = before?.matches('a, button, .hint, [onclick]') ? before : null
    if (!box.textContent!.trim() && !box.querySelector('img, audio, video')) { button?.remove(); box.remove(); continue }
    const label = group?.getAttribute('data-name') || button?.textContent?.trim() || 'More'
    button?.remove()
    const d = doc.createElement('details'), s = doc.createElement('summary')
    s.textContent = label
    box.hidden = false
    box.style.display = ''
    box.replaceWith(d)
    d.append(s, box)
  }
  doc.querySelectorAll('button').forEach((x) => x.remove()) // they need a script, so they'd do nothing
}

/** Only what makes a card work, such as a label placed over a picture. The deck's colours, fonts and boxes are left out. */
const KEEP = ['position', 'top', 'right', 'bottom', 'left', 'z-index', 'transform', 'display', 'visibility', 'opacity', 'float', 'clear', 'vertical-align', 'white-space', 'grid-template-columns', 'grid-area', 'flex-direction']
function layoutOnly(css: string): string {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(css)
  return [...sheet.cssRules].map((r) => {
    if (!(r instanceof CSSStyleRule) || /:(hover|active|focus)|^(html|body|\.card|\*)$/.test(r.selectorText)) return ''
    const kept = KEEP.map((p) => [p, r.style.getPropertyValue(p)]).filter(([p, v]) => v && v !== 'fixed' && v !== 'sticky' && !(p === 'visibility' && r.selectorText === '#io-original')) // a script would show that picture
    return kept.length ? `${r.selectorText}{${kept.map(([p, v]) => `${p}:${v}`).join(';')}}` : ''
  }).join('\n')
}

/** Colours the author picked stay, unless they'd be unreadable on white (text copied from a dark page). */
const pen = document.createElement('canvas').getContext('2d')!
function light(color: string): number {
  pen.fillStyle = '#000'
  pen.fillStyle = color
  const m = /^#(..)(..)(..)$/.exec(pen.fillStyle)
  return m ? (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255 : 0.6 // see-through: neither
}
function tidy(doc: Document) {
  // Text pasted from websites is full of spaces that forbid a line break, which then cuts words in half.
  const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) walk.currentNode.nodeValue = walk.currentNode.nodeValue!.replace(/\u00a0/g, ' ')
  for (const el of doc.querySelectorAll<HTMLElement>('[style], font')) {
    for (const p of ['font-family', 'font-size', 'line-height']) el.style.removeProperty(p)
    for (const a of ['face', 'size']) el.removeAttribute(a)
    if (el.style.color && light(el.style.color) > 0.55) el.style.color = ''
    if (light(el.getAttribute('color') || '#000') > 0.55) el.removeAttribute('color')
    const back = el.style.backgroundColor
    el.style.background = back && light(back) > 0.7 ? back : ''
  }
}
