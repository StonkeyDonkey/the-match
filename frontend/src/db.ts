// A tiny IndexedDB key-value store. Card words and pictures are too big for it: see deck/files.ts.
// Plans have a database of their own: adding a store to the first one would hang while an older app is open in another tab.
const DBS = { thematch: ['kv', 'decks', 'saved', 'events', 'unsent'], 'thematch-plan': ['plan', 'planUnsent'] } as const
export type StoreName = (typeof DBS)[keyof typeof DBS][number]

const opened = new Map<string, Promise<IDBDatabase>>()

function open(store: StoreName): Promise<IDBDatabase> {
  const name = store === 'plan' || store === 'planUnsent' ? 'thematch-plan' : 'thematch'
  let db = opened.get(name)
  if (!db) opened.set(name, db = new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1)
    req.onupgradeneeded = () => DBS[name].forEach((s) => req.result.createObjectStore(s))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
  return db
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open(store)).transaction(store, mode)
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

/** Study events or plan changes, all or nothing: kept for good, and in the "unsent" store until the server has them. */
export async function idbAddEvents(list: [id: string, event: unknown][], unsent: boolean, into: 'events' | 'plan' = 'events'): Promise<void> {
  const queue = into === 'plan' ? 'planUnsent' : 'unsent', tx = (await open(into)).transaction([into, queue], 'readwrite')
  for (const [id, e] of list) {
    tx.objectStore(into).put(e, id)
    if (unsent) tx.objectStore(queue).put(e, id)
  }
  return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error) })
}

export async function idbDeleteMany(store: StoreName, keys: string[]): Promise<void> {
  const tx = (await open(store)).transaction(store, 'readwrite')
  keys.forEach((k) => tx.objectStore(store).delete(k))
  return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error) })
}
