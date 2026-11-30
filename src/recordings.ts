// Bản ghi âm chỉ nằm trong IndexedDB của điện thoại, không gửi đi đâu.
const STORE = 'recordings'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('solar-english-recordings', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = action(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/** Bản đầu tiên của mỗi câu, được giữ nguyên để so sánh về sau. */
export async function getFirst(id: string): Promise<Blob | null> {
  try {
    return (await run<Blob | undefined>('readonly', (s) => s.get(`${id}:first`))) ?? null
  } catch {
    return null
  }
}

export async function saveFirst(id: string, blob: Blob): Promise<boolean> {
  try {
    const existing = await run<Blob | undefined>('readonly', (s) => s.get(`${id}:first`))
    if (!existing) await run('readwrite', (s) => s.put(blob, `${id}:first`))
    return true
  } catch {
    return false
  }
}
