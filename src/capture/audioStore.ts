// Recordings live on the device (IndexedDB) until transcribed, so capture works offline.
const DB = 'lifeos-audio'
const STORE = 'recordings'

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export const saveAudio = (id: string, blob: Blob) => run('readwrite', (s) => s.put(blob, id))
export const getAudio = (id: string) => run<Blob | undefined>('readonly', (s) => s.get(id))
export const deleteAudio = (id: string) => run('readwrite', (s) => s.delete(id))
