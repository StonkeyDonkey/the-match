// node src/deck/deck.test.ts   (set DECK=/path/to/deck.apkg to also check a real deck)
import assert from 'node:assert/strict'
import { openAsBlob, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { crc32, deflateRawSync, zstdCompressSync } from 'node:zlib'
import initSqlJs from 'sql.js'
import { parseApkg } from './apkg.ts'
import { mediaNames, renderCard, type NoteType } from './render.ts'
import { buildTopics, niceName } from './topics.ts'
import { listZip, readEntry } from './zip.ts'

const SQL = await initSqlJs()
const u8 = (s: string) => new TextEncoder().encode(s)

/** A small zip writer; big = write every size and place the way zips over 4 GB do. */
function zip(files: Record<string, Uint8Array>, { big = false, deflate = false } = {}) {
  const parts: Uint8Array[] = [], list: Uint8Array[] = []
  let at = 0
  for (const [name, data] of Object.entries(files)) {
    const body = deflate ? deflateRawSync(data) : data, n = u8(name)
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(deflate ? 8 : 0, 8); h.writeUInt16LE(n.length, 26)
    const x = big ? Buffer.alloc(28) : Buffer.alloc(0)
    if (big) { x.writeUInt16LE(1, 0); x.writeUInt16LE(24, 2); x.writeBigUInt64LE(BigInt(data.length), 4); x.writeBigUInt64LE(BigInt(body.length), 12); x.writeBigUInt64LE(BigInt(at), 20) }
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(deflate ? 8 : 0, 10); c.writeUInt32LE(crc32(data), 16)
    c.writeUInt32LE(big ? 0xffffffff : body.length, 20); c.writeUInt32LE(big ? 0xffffffff : data.length, 24)
    c.writeUInt16LE(n.length, 28); c.writeUInt16LE(x.length, 30); c.writeUInt32LE(big ? 0xffffffff : at, 42)
    parts.push(h, n, body); list.push(c, n, x); at += 30 + n.length + body.length
  }
  const size = list.reduce((s, p) => s + p.length, 0), count = Object.keys(files).length
  const tail: Uint8Array[] = []
  if (big) {
    const z = Buffer.alloc(56); z.writeUInt32LE(0x06064b50); z.writeBigUInt64LE(BigInt(count), 32); z.writeBigUInt64LE(BigInt(size), 40); z.writeBigUInt64LE(BigInt(at), 48)
    const l = Buffer.alloc(20); l.writeUInt32LE(0x07064b50); l.writeBigUInt64LE(BigInt(at + size), 8)
    tail.push(z, l)
  }
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(big ? 0xffff : count, 10); e.writeUInt32LE(big ? 0xffffffff : size, 12); e.writeUInt32LE(big ? 0xffffffff : at, 16)
  return new Blob([...parts, ...list, ...tail, e] as BlobPart[])
}

const LAYOUT = { name: 'Cloze', type: 1, css: '.card{color:red}', flds: [{ name: 'Text', ord: 0 }, { name: 'Extra', ord: 1 }], tmpls: [{ name: 'C', ord: 0, qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<hr>{{Extra}}<img src="_logo.png">' }] }
const NOTES = [
  { guid: 'aaa', tags: ' #AK::#FirstAid::04_Cardio::Murmurs #AK::Other ', flds: 'A {{c1::x}} {{c2::y}}\x1f<img src="heart 1.png">' },
  { guid: 'bbb', tags: ' #AK::#FirstAid::05_Endocrine ', flds: 'B {{c1::z}}\x1f<img src="gone.png"><img src="https://example.org/w.png">[sound:s.mp3]' },
  { guid: 'ccc', tags: '', flds: 'C {{c1::q}}\x1f' },
]
const pictures = ['heart 1.png', '_logo.png', 's.mp3', 'never used.png']

// A little protobuf writer for the newer format.
const varint = (n: number): number[] => (n > 127 ? [(n & 127) | 128, ...varint(n >>> 7)] : [n])
const field = (n: number, v: Uint8Array | number) => (typeof v === 'number' ? [...varint(n * 8), ...varint(v)] : [...varint(n * 8 + 2), ...varint(v.length), ...v])

function deck(newFormat: boolean, opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'deck-')), file = join(dir, 'c.db')
  const db = new DatabaseSync(file)
  db.exec('create table notes(id integer primary key, guid text, mid integer, tags text, flds text); create table cards(id integer primary key, nid integer, did integer, ord integer, due integer, odid integer)')
  if (newFormat) {
    db.exec('create table notetypes(id integer primary key, name text collate nocase , config blob); create table fields(ntid integer, ord integer, name text collate nocase , config blob, primary key(ntid, ord)) without rowid; create table templates(ntid integer, ord integer, name text, config blob, primary key(ntid, ord)) without rowid; create table decks(id integer primary key, name text collate nocase )')
    db.prepare('insert into notetypes values(7,?,?)').run('Cloze', new Uint8Array([...field(1, 1), ...field(3, u8(LAYOUT.css))]))
    LAYOUT.flds.forEach((f) => db.prepare('insert into fields values(7,?,?,?)').run(f.ord, f.name, new Uint8Array()))
    db.prepare('insert into fields values(99,0,?,?)').run('left over', new Uint8Array())
    db.prepare('insert into templates values(7,0,?,?)').run('C', new Uint8Array([...field(1, u8(LAYOUT.tmpls[0].qfmt)), ...field(2, u8(LAYOUT.tmpls[0].afmt))]))
    db.prepare('insert into decks values(5,?)').run('Big\x1fDeck')
  } else {
    db.exec('create table col(models text, decks text)')
    db.prepare('insert into col values(?,?)').run(JSON.stringify({ 7: LAYOUT }), JSON.stringify({ 5: { name: 'Big::Deck' } }))
  }
  let id = 1
  NOTES.forEach((n, i) => {
    db.prepare('insert into notes values(?,?,7,?,?)').run(i + 1, n.guid, n.tags, n.flds)
    for (let o = 0; o < (i ? 1 : 2); o++) db.prepare('insert into cards values(?,?,5,?,?,0)').run(id, i + 1, o, id++)
  })
  db.close()
  let raw: Uint8Array = readFileSync(file); rmSync(dir, { recursive: true })
  if (newFormat) raw = new Uint8Array(Buffer.from(Buffer.from(raw).toString('latin1').replaceAll('collate nocase ', 'collate unicase'), 'latin1'))
  const media = Object.fromEntries(pictures.map((name, i) => [String(i), newFormat ? zstdCompressSync(u8('bytes of ' + name)) : u8('bytes of ' + name)]))
  return newFormat
    ? zip({ 'collection.anki21b': zstdCompressSync(raw), 'collection.anki2': u8('please update'), media: zstdCompressSync(new Uint8Array(pictures.flatMap((n) => field(1, new Uint8Array(field(1, u8(n))))))), ...media }, opts)
    : zip({ 'collection.anki2': raw, media: u8(JSON.stringify(Object.fromEntries(pictures.map((n, i) => [i, n])))), ...media }, opts)
}

for (const [label, file] of [['new', deck(true)], ['old', deck(false)], ['old, zipped', deck(false, { deflate: true })], ['new, over-4-GB style', deck(true, { big: true })]] as const) {
  const d = await parseApkg(file, SQL)
  assert.equal(d.name, 'Deck', label)
  assert.deepEqual(d.keys, ['aaa:0', 'aaa:1', 'bbb:0', 'ccc:0'], label)
  // One folder, so the First Aid tags become the topics, and the untagged card isn't lost.
  assert.deepEqual(d.topics.map((t) => [t.name, [...t.cards]]), [['Cardio', [0, 1]], ['Endocrine', [2]], ['Everything else', [3]]], label)
  assert.equal(d.topics[0].path, '#AK::#FirstAid::04_Cardio')
  // Only files some card needs; the layout's own logo counts for every note.
  assert.deepEqual(d.media.map((m) => m.name), ['_logo.png', 'heart 1.png', 's.mp3'], label)
  assert.deepEqual(d.noteMedia, [[0, 1], [0, 2], [0]], label)
  assert.deepEqual([d.missing, d.web, d.skipped], [['gone.png'], 1, 0], label)
  assert.equal(new TextDecoder().decode(await readEntry(file, d.media[1].entry)), 'bytes of heart 1.png', label)
  const n = d.notes[0]
  assert.equal(renderCard(d.types[n.type], 1, n.fields).front, 'A x <span class="cloze">[...]</span>', label)
}
await assert.rejects(listZip(new Blob(['not a zip at all'])), /not_a_deck/)
await assert.rejects(parseApkg(zip({ 'hello.txt': u8('hi') }), SQL), /not_a_deck/)
const whole = deck(true)
await assert.rejects(readEntry(whole.slice(0, whole.size - 100), { at: whole.size - 120, size: 50, method: 0, crc: 0 }), /damaged_file/)
const heart = (await parseApkg(whole, SQL)).media[1].entry
await assert.rejects(readEntry(whole, { ...heart, crc: heart.crc ^ 1 }), /damaged_file/, 'a damaged picture is noticed')

// Card layouts
const T = (front: string, fields = ['T', 'X']): NoteType => ({ cloze: true, css: '', fields, templates: [{ front, back: front }] })
const show = (front: string, values: string[], ord = 0) => renderCard(T(front), ord, values)
assert.equal(show('{{cloze:T}}', ['a {{c1::b {{c2::c}}::h}} d', '']).front, 'a <span class="cloze">[h]</span> d')
assert.equal(show('{{cloze:T}}', ['a {{c1::b {{c2::c}}::h}} d', '']).back, 'a <span class="cloze">b c</span> d')
assert.equal(show('{{#X}}has{{/X}}{{^X}}none{{/X}}', ['', '<br>&nbsp;']).front, 'none')
assert.equal(show('{{#X}}has{{/X}}', ['', '<img src="a.png">']).front, 'has', 'a field with only a picture is not empty')
assert.equal(show('{{#T}}a{{#X}}b{{/X}}c{{/T}}', ['1', '']).front, 'ac')
assert.equal(show('{{hint:X}}', ['', 'secret']).front, '<details><summary>X</summary>secret</details>')
assert.equal(show('{{edit:cloze:T}}{{type:X}}', ['{{c1::z}}', 'typed']).front, '<span class="cloze">[...]</span>')
assert.equal(show('{{cloze:T}}', ['cost $& {{c1::$1}}', '']).back, 'cost $& <span class="cloze">$1</span>')

// Picture names as decks really write them
assert.deepEqual(mediaNames(`<img src="a b.png"><img src='c%20d.jpg'><img class=x src=e.png><IMG SRC="f&amp;g.png">[sound:h.mp3]<img src="100%.png"><img src="data:x">`).files,
  ['a b.png', 'c d.jpg', 'e.png', 'f&g.png', '100%.png', 'h.mp3'])
assert.deepEqual(mediaNames('<img src="https://x.org/a.png">').web, ['https://x.org/a.png'])

assert.equal(niceName('#04_Cardio-vascular_System'), 'Cardio-vascular System')
assert.equal(niceName('5-HT drugs'), '5-HT drugs')
assert.deepEqual(buildTopics('D', [['D'], ['D']], [[], []]).map((t) => [t.name, t.cards.length]), [['D', 2]])

const real = process.env.DECK
if (real && existsSync(real)) {
  const file = await openAsBlob(real), t = performance.now(), d = await parseApkg(file, SQL)
  console.log(`real deck: ${d.keys.length} cards, ${d.media.length} media, ${d.missing.length} missing, ${d.web} web, ${Math.round(performance.now() - t)} ms, topics: ${d.topics.map((x) => `${x.name} ${x.cards.length}`).join(', ')}`)
  for (let k = 0; k < d.keys.length; k++) {
    const n = d.notes[d.note[k]], c = renderCard(d.types[n.type], d.ord[k], n.fields)
    assert.ok(c.back && !/\{\{/.test(c.front + c.back), d.keys[k])
  }
}
console.log('deck tests passed')
