// A recording waits on the device (IndexedDB) only until it is transcribed, so capture works offline.
// Audio is never kept after that (Jay, Dec 1): the words are the record. Key = capture id.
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
export const audioKeys = () => run<IDBValidKey[]>('readonly', (s) => s.getAllKeys()).then((k) => k.map(String))
/** Remove a capture's recording (and any older "Add more" pieces saved as `<id>#<n>`). */
export const deleteAudio = (id: string) => run('readwrite', (s) => s.delete(IDBKeyRange.bound(id, `${id}￿`)))
