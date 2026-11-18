// Recordings live on the device (IndexedDB) until transcribed, so capture works offline.
// Keys: `<captureId>` for the first recording, `<captureId>#<n>` for each "Add more".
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

export const saveAudio = (key: string, blob: Blob) => run('readwrite', (s) => s.put(blob, key))
export const getAudio = (key: string) => run<Blob | undefined>('readonly', (s) => s.get(key))
/** Remove a capture's recording and every "Add more" piece. */
export const deleteAudio = (id: string) => run('readwrite', (s) => s.delete(IDBKeyRange.bound(id, `${id}￿`)))
