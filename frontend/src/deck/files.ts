// What a deck looks like once it is on the device. The index is in IndexedDB; words and pictures
// are in the browser's private file storage, so a deck of any size never has to fit in memory.
import type { NoteType } from './render.ts'
import type { Topic } from './topics.ts'

export type DeckRecord = {
  id: string
  name: string
  addedAt: string
  types: NoteType[]
  topics: Topic[]
  /** Added since the deck's own labels can be chosen too; not there on decks from before. */
  labels?: true
  keys: string[]
  note: Uint32Array
  ord: Uint16Array
  /** Where each note's words are in words.bin: note n is bytes wordsAt[n] to wordsAt[n + 1]. */
  wordsAt: Float64Array
  noteType: Uint16Array
  /** Media of note n: mediaOf[mediaFrom[n]] to mediaOf[mediaFrom[n + 1]]. */
  mediaFrom: Uint32Array
  mediaOf: Uint32Array
  mediaName: string[]
  /** Size inside the deck file; also how a re-chosen file is recognised. */
  mediaSize: Uint32Array
  missing: string[]
  web: number
  skipped: number
}

/** Which media are on the device. chunk 0 = not saved, BROKEN = damaged inside the deck file itself. */
export type Saved = { id: string; chunk: Uint16Array; at: Uint32Array; len: Uint32Array }
export const BROKEN = 0xffff

/** A deck gives way to a newer version of itself: one that has most of its cards. A small deck never replaces a big one it is part of. */
export function replaces(old: string[], added: string[]): boolean {
  const keys = new Set(added)
  return old.filter((k) => keys.has(k)).length > old.length / 2
}

export async function deckFolder(id: string, create = false): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory()
  return (await root.getDirectoryHandle('decks', { create: true })).getDirectoryHandle(id, { create })
}

export async function deleteDeckFiles(id: string) {
  const root = await navigator.storage.getDirectory()
  const decks = await root.getDirectoryHandle('decks', { create: true })
  await decks.removeEntry(id, { recursive: true }).catch(() => {})
}
