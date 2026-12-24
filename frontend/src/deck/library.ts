// The page's side of decks: starts jobs in the worker and reads cards and pictures back.
import { idbAll, idbDelete, idbGet, idbSet } from '../db.ts'
import { BROKEN, deckFolder, deleteDeckFiles, type DeckRecord, type Saved } from './files.ts'
import { renderCard } from './render.ts'
import type { Job, Reply } from './worker.ts'

export type Deck = DeckRecord & { saved: Saved }

export async function loadDecks(): Promise<Deck[]> {
  const [decks, saved] = await Promise.all([idbAll<DeckRecord>('decks'), idbAll<Saved>('saved')])
  return decks.map((d) => ({ ...d, saved: saved.find((s) => s.id === d.id)! })).filter((d) => d.saved).sort((a, b) => a.addedAt.localeCompare(b.addedAt))
}
export const loadSaved = (id: string) => idbGet<Saved>('saved', id)

export async function removeDeck(id: string) {
  await idbDelete('decks', id)
  await idbDelete('saved', id)
  await deleteDeckFiles(id)
}

/** A new worker per job: closing it afterwards gives the memory of a big deck back to the phone. */
export function runJob(job: Job, on: (r: Reply) => void = () => {}): Promise<string> {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  return new Promise<string>((resolve, reject) => {
    w.onmessage = (e: MessageEvent<Reply>) => {
      const r = e.data
      if ('ok' in r) resolve(r.ok)
      else if ('error' in r) reject(new Error(r.error))
      else on(r)
    }
    w.onerror = () => reject(new Error('failed'))
    w.postMessage(job)
  }).finally(() => w.terminate())
}

export const mediaOfCard = (d: DeckRecord, k: number) => d.mediaOf.subarray(d.mediaFrom[d.note[k]], d.mediaFrom[d.note[k] + 1])
/** The rule of the app: a card may be studied only when every picture and sound it needs is on the device. */
export const cardReady = (d: Deck, k: number) => mediaOfCard(d, k).every((m) => d.saved.chunk[m] !== 0)

/** Media these cards still need, and how big they are. */
export function stillNeeded(d: Deck, cards: Iterable<number>): { media: Uint32Array; size: number } {
  const need = new Set<number>()
  for (const k of cards) for (const m of mediaOfCard(d, k)) if (!d.saved.chunk[m]) need.add(m)
  let size = 0
  for (const m of need) size += d.mediaSize[m]
  return { media: Uint32Array.from(need), size }
}

/** Picture files that none of these cards use, so they can go. Files hold about 64 MB each and go whole. */
export function unused(d: Deck, cards: Iterable<number>): { chunks: number[]; size: number } {
  const used = new Set<number>(), sizes = new Map<number, number>()
  for (const k of cards) for (const m of mediaOfCard(d, k)) used.add(d.saved.chunk[m])
  d.saved.chunk.forEach((c, m) => { if (c && c !== BROKEN && !used.has(c)) sizes.set(c, (sizes.get(c) || 0) + d.saved.len[m]) })
  return { chunks: [...sizes.keys()], size: [...sizes.values()].reduce((a, b) => a + b, 0) }
}

export const removePictures = (id: string, chunks: number[]) => navigator.locks.request('thematch-files', async () => {
  const s = await loadSaved(id)
  if (!s) return
  // The index first: it must never list a picture that is gone.
  await idbSet('saved', id, { ...s, chunk: s.chunk.map((c) => (chunks.includes(c) ? 0 : c)) })
  const dir = await deckFolder(id)
  for (const c of chunks) await dir.removeEntry(`media-${c}.bin`).catch(() => {})
})

export async function readCard(d: DeckRecord, k: number) {
  const n = d.note[k]
  const file = await (await (await deckFolder(d.id)).getFileHandle('words.bin')).getFile()
  const fields = (await file.slice(d.wordsAt[n], d.wordsAt[n + 1]).text()).split('\x1f')
  const type = d.types[d.noteType[n]]
  return { ...renderCard(type, d.ord[k], fields), css: type.css }
}

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm',
}

/** A picture or sound from the device, or null when the deck file itself has none (or a damaged one). */
export async function readMedia(d: Deck, name: string): Promise<Blob | null> {
  const m = nameIndex(d).get(name)
  if (m === undefined || !d.saved.chunk[m] || d.saved.chunk[m] === BROKEN) return null
  const file = await (await (await deckFolder(d.id)).getFileHandle(`media-${d.saved.chunk[m]}.bin`)).getFile()
  return file.slice(d.saved.at[m], d.saved.at[m] + d.saved.len[m], MIME[name.split('.').pop()!.toLowerCase()] || '')
}

const names = new WeakMap<string[], Map<string, number>>()
function nameIndex(d: DeckRecord) {
  let m = names.get(d.mediaName)
  if (!m) names.set(d.mediaName, m = new Map(d.mediaName.map((n, i) => [n, i])))
  return m
}
