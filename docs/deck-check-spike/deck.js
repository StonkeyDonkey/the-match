// Throwaway test: reads an Anki .apkg inside the browser. The file is never unpacked or uploaded:
// only the slices that are needed are read from it.
const Deck = (() => {
  const text = (u8) => new TextDecoder().decode(u8)
  const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer())

  /** The zip's list of files: Map name -> {at, size, method}. Handles files over 4 GB (zip64). */
  async function zipIndex(file) {
    const tailAt = Math.max(0, file.size - 66000)
    const tail = new DataView((await bytes(file.slice(tailAt))).buffer)
    let e = tail.byteLength - 22
    while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--
    if (e < 0) throw new Error('This is not an Anki deck file (.apkg)')
    let count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true)
    if (e >= 20 && tail.getUint32(e - 20, true) === 0x07064b50) {
      const z = Number(tail.getBigUint64(e - 12, true))
      const v = new DataView((await bytes(file.slice(z, z + 56))).buffer)
      count = Number(v.getBigUint64(32, true)); size = Number(v.getBigUint64(40, true)); at = Number(v.getBigUint64(48, true))
    }
    const raw = await bytes(file.slice(at, at + size)), d = new DataView(raw.buffer), files = new Map()
    for (let p = 0, i = 0; i < count; i++) {
      const n = d.getUint16(p + 28, true), x = d.getUint16(p + 30, true), c = d.getUint16(p + 32, true)
      const f = { method: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), at: d.getUint32(p + 42, true) }
      const full = d.getUint32(p + 24, true)
      for (let q = p + 46 + n; q < p + 46 + n + x; q += 4 + d.getUint16(q + 2, true)) {
        if (d.getUint16(q, true) !== 1) continue
        let r = q + 4
        if (full === 0xffffffff) r += 8
        if (f.size === 0xffffffff) { f.size = Number(d.getBigUint64(r, true)); r += 8 }
        if (f.at === 0xffffffff) f.at = Number(d.getBigUint64(r, true))
      }
      files.set(text(raw.subarray(p + 46, p + 46 + n)), f)
      p += 46 + n + x + c
    }
    return files
  }

  async function readEntry(file, f) {
    const h = new DataView((await bytes(file.slice(f.at, f.at + 30))).buffer)
    const from = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true)
    let part = file.slice(from, from + f.size)
    if (f.method === 8) part = await new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
    const u8 = await bytes(part)
    return u8[0] === 0x28 && u8[1] === 0xb5 && u8[2] === 0x2f && u8[3] === 0xfd ? fzstd.decompress(u8) : u8
  }

  /** Protobuf, just enough: calls on(fieldNumber, value) for each field. */
  function proto(u8, on) {
    let p = 0
    const num = () => { let v = 0, m = 1, b; do { b = u8[p++]; v += (b & 127) * m; m *= 128 } while (b & 128); return v }
    while (p < u8.length) {
      const k = num(), n = Math.floor(k / 8), w = k % 8
      if (w === 0) on(n, num())
      else if (w === 2) { const l = num(); on(n, u8.subarray(p, p + l)); p += l }
      else p += w === 5 ? 4 : 8
    }
  }

  /** Anki sorts names with its own rule ("unicase") that SQLite lacks; swap in a standard one, same length. */
  function patchSort(db) {
    const word = new TextEncoder().encode('COLLATE unicase'), nocase = new TextEncoder().encode('nocase ')
    for (let i = db.indexOf(117); i >= 0; i = db.indexOf(117, i + 1)) { // 117 = "u"
      if (i < 8) continue
      let ok = true
      for (let k = 0; k < 15 && ok; k++) ok = (db[i - 8 + k] | 32) === (word[k] | 32)
      if (ok) db.set(nocase, i)
    }
  }

  async function open(file, SQL, say = () => {}) {
    await say('Reading the list of files')
    const files = await zipIndex(file)
    if (!files.has('collection.anki21b')) {
      throw new Error(files.has('collection.anki2') || files.has('collection.anki21')
        ? 'This deck is in the older Anki format. This test reads only the newer one; the real app needs both.'
        : 'No Anki cards found in this file')
    }
    await say('Unpacking the cards')
    const raw = await readEntry(file, files.get('collection.anki21b'))
    patchSort(raw)
    await say('Opening the cards')
    const db = new SQL.Database(raw)
    const rows = (sql, args) => { const s = db.prepare(sql, args), out = []; while (s.step()) out.push(s.get()); s.free(); return out }

    const types = new Map()
    for (const [id, name, config] of rows('select id,name,config from notetypes')) {
      const t = { name, cloze: false, css: '', fields: [], templates: [] }
      proto(config, (n, v) => { if (n === 1) t.cloze = v === 1; if (n === 3) t.css = text(v) })
      types.set(id, t)
    }
    for (const [id, name] of rows('select ntid,name from fields order by ntid,ord')) types.get(id)?.fields.push(name) // shared decks keep leftovers of unused layouts
    for (const [id, config] of rows('select ntid,config from templates order by ntid,ord')) {
      const t = { front: '', back: '' }
      proto(config, (n, v) => { if (n === 1) t.front = text(v); if (n === 2) t.back = text(v) })
      types.get(id)?.templates.push(t)
    }

    await say('Reading the list of pictures')
    const media = new Map()
    let i = 0
    if (files.has('media')) proto(await readEntry(file, files.get('media')), (n, v) => {
      if (n !== 1) return
      let name = '', zip = i++
      proto(v, (m, x) => { if (m === 1) name = text(x); if (m === 255) zip = x })
      if (files.has(String(zip))) media.set(name.normalize('NFC'), files.get(String(zip)))
    })

    await say('Sorting cards into topics')
    const decks = new Map(rows('select id,name from decks').map(([id, name]) => [id, name.split('\x1f')]))
    const cards = [], byDeck = tree(), byTag = tree()
    for (const [id, did, tags] of rows('select c.id,c.did,n.tags from cards c join notes n on n.id=c.nid order by c.due,c.id')) {
      const k = cards.push(id) - 1
      add(byDeck, decks.get(did) || ['?'], k)
      for (const t of tags.split(' ')) if (t) add(byTag, t.split('::'), k)
    }
    const one = (sql) => rows(sql)[0][0]
    return {
      cards, byDeck: skipSingles(byDeck), byTag: skipSingles(byTag), media, types,
      notes: one('select count(*) from notes'),
      withPicture: one("select count(*) from notes where flds like '%<img%'"),
      withSound: one("select count(*) from notes where flds like '%[sound:%'"),
      occlusion: [...types].filter(([, t]) => t.templates.some((x) => x.front.includes('imageOcclusion'))).reduce((n, [id]) => n + one('select count(*) from notes where mid=' + id), 0),
      dbSize: raw.length,
      card(k) {
        const [ord, mid, flds] = rows('select c.ord,n.mid,n.flds from cards c join notes n on n.id=c.nid where c.id=?', [cards[k]])[0]
        return render(types.get(mid), ord, flds.split('\x1f'))
      },
      async picture(name) {
        const f = media.get(name.normalize('NFC'))
        return f && new Blob([await readEntry(file, f)], { type: MIME[name.split('.').pop().toLowerCase()] || '' })
      },
      close: () => db.close(),
    }
  }

  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif' }

  const tree = (name = '') => ({ name, cards: [], kids: new Map() })
  function add(node, path, k) {
    for (const name of path) {
      if (!node.kids.has(name)) node.kids.set(name, tree(name))
      node = node.kids.get(name)
      if (node.cards[node.cards.length - 1] !== k) node.cards.push(k)
    }
  }
  /** "Mnemosyne > First Aid > Pharmacology > ..." starts at the first level that offers a choice. */
  function skipSingles(node) {
    while (node.kids.size === 1 && [...node.kids.values()][0].kids.size) node = [...node.kids.values()][0]
    return node
  }

  /** Anki's card layout: {{Field}}, {{cloze:Field}}, {{#Field}}...{{/Field}}. */
  function render(type, ord, values) {
    const f = Object.fromEntries(type.fields.map((name, i) => [name, values[i] || '']))
    const tpl = type.templates[type.cloze ? 0 : ord]
    const fill = (html, back, front) => {
      let prev
      do { prev = html; html = html.replace(/\{\{([#^])([^}]+)\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\2\}\}/g, (_, s, name, inner) => (!!(f[name.trim()] || '').trim() === (s === '#') ? inner : '')) } while (html !== prev)
      return html.replace(/\{\{([^}]+)\}\}/g, (_, x) => {
        const parts = x.trim().split(':'), name = parts.pop()
        if (name === 'FrontSide') return front
        const v = f[name] ?? ''
        if (parts.includes('cloze')) return cloze(v, ord + 1, back)
        return parts.includes('type') && !back ? '' : v
      })
    }
    const front = fill(tpl.front, false, '')
    return { front, back: fill(tpl.back, true, front), css: type.css }
  }
  function cloze(html, n, back) {
    let prev
    do {
      prev = html
      html = html.replace(/\{\{c(\d+)::((?:(?!\{\{c\d+::)[\s\S])*?)\}\}/g, (_, c, inner) => {
        const [answer, hint] = inner.split('::')
        return Number(c) !== n ? answer : `<span class="cloze">${back ? answer : `[${hint || '...'}]`}</span>`
      })
    } while (html !== prev)
    return html
  }

  return { open, render, zipIndex }
})()
if (typeof module !== 'undefined') module.exports = Deck
