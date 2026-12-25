// Runs off the main thread: reads the deck file, and writes words and pictures to the device.
import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { idbGet, idbSet } from '../db.ts'
import { listMedia, parseApkg, type Step } from './apkg.ts'
import { BROKEN, deckFolder, deleteDeckFiles, type DeckRecord, type Saved } from './files.ts'
import { listZip, readEntry, type Source } from './zip.ts'

export type Job = { do: 'add'; file: Source } | { do: 'save'; file: Source; id: string; media: Uint32Array }
export type Reply = { step: Step } | { done: number; total: number } | { ok: string } | { error: string }

/** Only exists inside workers, so it isn't in the page's type library. */
type SyncHandle = { write(b: Uint8Array): number; flush(): void; close(): void; truncate(n: number): void }
const CHUNK = 64e6 // how much work an interruption can cost

const say = (r: Reply) => self.postMessage(r)
async function openForWriting(dir: FileSystemDirectoryHandle, name: string): Promise<SyncHandle> {
  const h = await (await dir.getFileHandle(name, { create: true }) as unknown as { createSyncAccessHandle(): Promise<SyncHandle> }).createSyncAccessHandle()
  h.truncate(0)
  return h
}
function put(h: SyncHandle, b: Uint8Array) {
  if (b.length && h.write(b) !== b.length) throw new DOMException('short write', 'QuotaExceededError')
}

async function add(file: Source): Promise<string> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const d = await parseApkg(file, SQL, (step) => say({ step }))
  const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
  try {
    const words = await openForWriting(await deckFolder(id, true), 'words.bin')
    const wordsAt = new Float64Array(d.notes.length + 1), mediaFrom = new Uint32Array(d.notes.length + 1)
    try {
      // In batches: one write per note makes a 90,000-card deck take many seconds.
      const enc = new TextEncoder()
      let batch: Uint8Array[] = [], waiting = 0
      const writeOut = async () => { put(words, new Uint8Array(await new Blob(batch as BlobPart[]).arrayBuffer())); batch = []; waiting = 0 }
      for (const [i, n] of d.notes.entries()) {
        const b = enc.encode(n.fields.join('\x1f'))
        batch.push(b); waiting += b.length
        if (waiting > 4e6) await writeOut()
        wordsAt[i + 1] = wordsAt[i] + b.length; mediaFrom[i + 1] = mediaFrom[i] + d.noteMedia[i].length
      }
      await writeOut()
      words.flush()
    } finally { words.close() }
    const n = d.media.length
    await idbSet('saved', id, { id, chunk: new Uint16Array(n), at: new Uint32Array(n), len: new Uint32Array(n) } satisfies Saved)
    await idbSet('decks', id, {
      id, name: d.name, addedAt: new Date().toISOString(), types: d.types, topics: d.topics, labels: true, keys: d.keys, note: d.note, ord: d.ord,
      wordsAt, noteType: Uint16Array.from(d.notes, (x) => x.type), mediaFrom, mediaOf: Uint32Array.from(d.noteMedia.flat()),
      mediaName: d.media.map((m) => m.name), mediaSize: Uint32Array.from(d.media, (m) => m.entry.size), missing: d.missing, web: d.web, skipped: d.skipped,
    } satisfies DeckRecord)
    return id
  } catch (e) { await deleteDeckFiles(id); throw e }
}

/**
 * Pictures go into numbered files of about 64 MB. A file is closed before the index says its pictures
 * are saved, so whatever interrupts this, the index is never ahead of what is really on the device.
 */
async function save(file: Source, id: string, wanted: Uint32Array): Promise<string> {
  const deck = await idbGet<DeckRecord>('decks', id), saved = await idbGet<Saved>('saved', id)
  if (!deck || !saved) throw new Error('no_deck')
  const inFile = await listMedia(file, await listZip(file))
  for (let m = 0; m < deck.mediaName.length; m++) if (inFile.get(deck.mediaName[m])?.size !== deck.mediaSize[m]) throw new Error('other_deck')

  const todo = [...wanted].filter((m) => !saved.chunk[m]), dir = await deckFolder(id)
  let chunk = saved.chunk.reduce((a, c) => (c !== BROKEN && c > a ? c : a), 0)
  let i = 0
  while (i < todo.length) {
    const out = await openForWriting(dir, `media-${++chunk}.bin`)
    const next: Saved = { id, chunk: saved.chunk.slice(), at: saved.at.slice(), len: saved.len.slice() }
    let at = 0
    try {
      for (; i < todo.length && at < CHUNK; i++) {
        const m = todo[i]
        let b: Uint8Array | null = null
        try { b = await readEntry(file, inFile.get(deck.mediaName[m])!) } catch (e) { if ((e as Error).message !== 'damaged_file') throw e }
        if (!b?.length) { next.chunk[m] = BROKEN; continue }
        put(out, b)
        next.chunk[m] = chunk; next.at[m] = at; next.len[m] = b.length
        at += b.length
        if (i % 25 === 0) say({ done: i, total: todo.length })
      }
      out.flush()
    } finally { out.close() }
    await idbSet('saved', id, next)
    Object.assign(saved, next)
    say({ done: i, total: todo.length })
  }
  return id
}

self.onmessage = async (e: MessageEvent<Job>) => {
  const job = e.data
  try {
    // One at a time, also across two open tabs.
    say({ ok: await navigator.locks.request('thematch-files', () => (job.do === 'add' ? add(job.file) : save(job.file, job.id, job.media))) as string })
  } catch (err) {
    const e = err as Error
    // A file the phone can no longer read (moved, or still in iCloud) reports NotReadable or NotFound.
    say({ error: e.name === 'QuotaExceededError' ? 'full' : /^Not(Readable|Found)Error$/.test(e.name) ? 'unreadable' : /^\w+$/.test(e.message) ? e.message : 'failed: ' + e.message })
  }
}
