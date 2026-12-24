// A tiny IndexedDB key-value store. Card words and pictures are too big for it: see deck/files.ts.
const DB_NAME = 'thematch'
const STORES = ['kv', 'decks', 'saved', 'events', 'unsent'] as const
export type StoreName = (typeof STORES)[number]

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  return dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => STORES.forEach((s) => req.result.createObjectStore(s))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction(store, mode)
  const req = work(tx.objectStore(store))
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = tx.onabort = () => reject(tx.error || req.error)
  })
}

export const idbGet = <T>(store: StoreName, key: string) => run<T | undefined>(store, 'readonly', (s) => s.get(key))
export const idbAll = <T>(store: StoreName) => run<T[]>(store, 'readonly', (s) => s.getAll())
export const idbSet = (store: StoreName, key: string, value: unknown) => run(store, 'readwrite', (s) => s.put(value, key))
export const idbDelete = (store: StoreName, key: string) => run(store, 'readwrite', (s) => s.delete(key))
export const idbClear = (store: StoreName) => run(store, 'readwrite', (s) => s.clear())

/** Study events, all or nothing: kept for good in "events", and in "unsent" until the server has them. */
export async function idbAddEvents(list: [id: string, event: unknown][], unsent: boolean): Promise<void> {
  const tx = (await open()).transaction(['events', 'unsent'], 'readwrite')
  for (const [id, e] of list) {
    tx.objectStore('events').put(e, id)
    if (unsent) tx.objectStore('unsent').put(e, id)
  }
  return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error) })
}

export async function idbDeleteMany(store: StoreName, keys: string[]): Promise<void> {
  const tx = (await open()).transaction(store, 'readwrite')
  keys.forEach((k) => tx.objectStore(store).delete(k))
  return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error) })
}
