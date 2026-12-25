import type { Database, SqlJsStatic, SqlValue } from 'sql.js'
import { mediaNames, type NoteType } from './render.ts'
import { buildTopics, type Topic } from './topics.ts'
import { listZip, readEntry, type Entry, type Source } from './zip.ts'

export type Parsed = {
  name: string
  types: NoteType[]
  /** One per note: [type, ...fields]; written to a file on the device, not kept in memory. */
  notes: { type: number; fields: string[] }[]
  /** Card key = Anki's permanent note id + card number, the same in every version of the deck. */
  keys: string[]
  note: Uint32Array
  ord: Uint16Array
  topics: Topic[]
  /** Every picture and sound some card needs, and where it is in the deck file. */
  media: { name: string; entry: Entry }[]
  /** For each note, which media it needs. */
  noteMedia: number[][]
  /** Named by a card but not inside the deck file. */
  missing: string[]
  web: number
  /** Cards we can't show properly yet (they cover parts of a picture); left out, never shown wrong. */
  skipped: number
}

const text = (u8: Uint8Array) => new TextDecoder().decode(u8)

/** Protobuf, just enough: calls on(fieldNumber, value) for each field. */
function proto(u8: Uint8Array, on: (n: number, v: number | Uint8Array) => void) {
  let p = 0
  const num = () => { let v = 0, m = 1, b; do { b = u8[p++]; v += (b & 127) * m; m *= 128 } while (b & 128); return v }
  while (p < u8.length) {
    const k = num(), n = Math.floor(k / 8), w = k % 8
    if (w === 0) on(n, num())
    else if (w === 2) { const l = num(); on(n, u8.subarray(p, p + l)); p += l }
    else p += w === 5 ? 4 : 8
  }
}

/** Anki sorts names with its own rule ("unicase"), which SQLite lacks: swap in a standard one of the same length. */
function patchSort(db: Uint8Array) {
  const word = new TextEncoder().encode('collate unicase'), standard = new TextEncoder().encode('nocase ')
  for (let i = db.indexOf(117, 8); i >= 0; i = db.indexOf(117, i + 1)) { // 117 = "u"
    let k = 0
    while (k < 15 && (db[i - 8 + k] | 32) === word[k]) k++
    if (k === 15) db.set(standard, i)
  }
}

function* rows(db: Database, sql: string): Generator<SqlValue[]> {
  const s = db.prepare(sql)
  try { while (s.step()) yield s.get() } finally { s.free() }
}

function newTypes(db: Database) {
  const types = new Map<string, NoteType>()
  for (const [id, config] of rows(db, 'select cast(id as text), config from notetypes')) {
    const t: NoteType = { cloze: false, css: '', fields: [], templates: [] }
    proto(config as Uint8Array, (n, v) => { if (n === 1) t.cloze = v === 1; if (n === 3) t.css = text(v as Uint8Array) })
    types.set(id as string, t)
  }
  // Shared decks keep leftovers of layouts they no longer use, hence the "?.".
  for (const [id, name] of rows(db, 'select cast(ntid as text), name from fields order by ntid, ord')) types.get(id as string)?.fields.push(name as string)
  for (const [id, config] of rows(db, 'select cast(ntid as text), config from templates order by ntid, ord')) {
    const t = { front: '', back: '' }
    proto(config as Uint8Array, (n, v) => { if (n === 1) t.front = text(v as Uint8Array); if (n === 2) t.back = text(v as Uint8Array) })
    types.get(id as string)?.templates.push(t)
  }
  const folders = new Map<string, string[]>()
  for (const [id, name] of rows(db, 'select cast(id as text), name from decks')) folders.set(id as string, (name as string).split('\x1f'))
  return { types, folders }
}

function oldTypes(db: Database) {
  const [models, decks] = rows(db, 'select models, decks from col').next().value as [string, string]
  type Model = { type: number; css: string; flds: { name: string; ord: number }[]; tmpls: { qfmt: string; afmt: string; ord: number }[] }
  const byOrd = (a: { ord: number }, b: { ord: number }) => a.ord - b.ord
  const types = new Map(Object.entries(JSON.parse(models) as Record<string, Model>).map(([id, m]) => [id, {
    cloze: m.type === 1, css: m.css || '', fields: m.flds.sort(byOrd).map((f) => f.name),
    templates: m.tmpls.sort(byOrd).map((t) => ({ front: t.qfmt, back: t.afmt })),
  } as NoteType]))
  const folders = new Map(Object.entries(JSON.parse(decks) as Record<string, { name: string }>).map(([id, d]) => [id, d.name.split('::')]))
  return { types, folders }
}

export type Step = 'reading' | 'unpacking' | 'sorting'

/** Every picture and sound in the deck file, by name. */
export async function listMedia(src: Source, files: Map<string, Entry>): Promise<Map<string, Entry>> {
  const found = new Map<string, Entry>(), list = files.get('media')
  const keep = (name: string, zip: string) => { const e = files.get(zip); if (e) found.set(name.normalize('NFC'), e) }
  if (!list) return found
  const raw = await readEntry(src, list)
  if (files.has('collection.anki21b')) {
    let i = 0
    proto(raw, (n, v) => {
      if (n !== 1) return
      let name = '', zip = i++
      proto(v as Uint8Array, (m, x) => { if (m === 1) name = text(x as Uint8Array); if (m === 255) zip = x as number })
      keep(name, String(zip))
    })
  } else for (const [zip, name] of Object.entries(JSON.parse(text(raw) || '{}') as Record<string, string>)) keep(name, zip)
  return found
}

export async function parseApkg(src: Source, SQL: SqlJsStatic, step: (s: Step) => void = () => {}): Promise<Parsed> {
  step('reading')
  const files = await listZip(src)
  const newest = files.get('collection.anki21b'), db0 = newest || files.get('collection.anki21') || files.get('collection.anki2')
  if (!db0) throw new Error('not_a_deck')

  const inZip = await listMedia(src, files)

  step('unpacking')
  let raw: Uint8Array | null = await readEntry(src, db0)
  patchSort(raw)
  const db = new SQL.Database(raw)
  raw = null // big decks: let this copy go before reading the cards
  try {
    step('sorting')
    const { types, folders } = newest ? newTypes(db) : oldTypes(db)
    const typeIds = [...types.keys()], typeList = [...types.values()]
    const media: Parsed['media'] = [], mediaId = new Map<string, number>(), missing = new Set<string>()
    let web = 0
    const idsOf = (html: string) => {
      const names = mediaNames(html), ids: number[] = []
      if (names.web.length) web++
      for (const name of names.files) {
        const e = inZip.get(name)
        if (!e) { missing.add(name); continue }
        if (!mediaId.has(name)) { mediaId.set(name, media.length); media.push({ name, entry: e }) }
        ids.push(mediaId.get(name)!)
      }
      return ids
    }
    // Pictures that belong to the layout itself (a logo, say) are needed by every card using it.
    // "{{Field}}" inside a layout's own <img> is not a file name.
    const layoutMedia = typeList.map((t) => t.templates.flatMap((x) => idsOf((x.front + x.back).replace(/<[^>]*\{\{[^>]*>/g, ''))))
    const covers = typeList.map((t) => t.templates.some((x) => x.front.includes('imageOcclusion')))

    const notes: Parsed['notes'] = [], noteMedia: number[][] = [], noteAt = new Map<string, number>(), guids: string[] = [], tagsOf: string[][] = []
    for (const [id, guid, mid, tags, flds] of rows(db, 'select cast(id as text), guid, cast(mid as text), tags, flds from notes')) {
      const type = typeIds.indexOf(mid as string)
      if (type < 0) continue
      noteAt.set(id as string, notes.length)
      guids.push(String(guid))
      tagsOf.push((tags as string).split(/[ \u3000]/).filter(Boolean)) // Anki takes the wide space too
      notes.push({ type, fields: String(flds).split('\x1f') })
      noteMedia.push([...new Set([...layoutMedia[type], ...idsOf(String(flds))])])
    }

    const keys: string[] = [], note: number[] = [], ord: number[] = [], where: string[][] = [], tags: string[][] = []
    let skipped = 0
    for (const [nid, did, o] of rows(db, 'select cast(nid as text), cast(case when odid then odid else did end as text), ord from cards order by due, id')) {
      const n = noteAt.get(nid as string)
      if (n === undefined) continue
      if (covers[notes[n].type]) { skipped++; continue }
      keys.push(guids[n] + ':' + o); note.push(n); ord.push(o as number)
      where.push(folders.get(did as string) || ['Cards']); tags.push(tagsOf[n])
    }
    if (!keys.length) throw new Error('no_cards')
    let shared = where[0]
    for (const w of where) {
      let n = 0
      while (n < shared.length && w[n] === shared[n]) n++
      shared = shared.slice(0, n)
    }
    const name = shared.at(-1) || where[0][0]
    return {
      name, types: typeList, notes, keys, note: Uint32Array.from(note), ord: Uint16Array.from(ord),
      topics: buildTopics(name, where, tags), media, noteMedia, missing: [...missing], web, skipped,
    }
  } finally { db.close() }
}
