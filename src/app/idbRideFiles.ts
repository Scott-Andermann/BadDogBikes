import type { RideFiles } from './rideHistory'

const databaseName = 'badDogBikes.rideFiles'
const storeName = 'files'

/**
 * FIT files in IndexedDB, one record per file name. IndexedDB can be missing, blocked or full, and a stuck
 * request never answers, so every call rejects within `timeoutMs`. A failed open is not remembered: the next call tries again.
 */
export function createIdbRideFiles(
  getFactory: () => IDBFactory | undefined,
  timeoutMs = 8000,
): RideFiles {
  let opened: Promise<IDBDatabase> | null = null
  const forget = () => {
    opened = null
  }

  const open = () => {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const factory = getFactory()
      if (!factory) throw new Error('This browser has no IndexedDB to keep FIT files in.')
      const request = factory.open(databaseName, 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore(storeName)
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          forget()
        }
        db.onclose = forget
        resolve(db)
      }
      request.onerror = () => reject(request.error ?? new Error('IndexedDB would not open.'))
      request.onblocked = () => reject(new Error('IndexedDB is blocked by another tab.'))
    })
    opened.catch(forget)
    return opened
  }

  const run = <T>(
    mode: IDBTransactionMode,
    use: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    // Once a call is reported as failed, it must not go on to change anything.
    let gaveUp = false
    let running: IDBTransaction | undefined
    const work = open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          if (gaveUp) return reject(new Error('IndexedDB did not answer.'))
          const transaction = (running = db.transaction(storeName, mode))
          const request = use(transaction.objectStore(storeName))
          transaction.oncomplete = () => resolve(request.result)
          transaction.onerror = () =>
            reject(transaction.error ?? request.error ?? new Error('IndexedDB failed.'))
          transaction.onabort = () =>
            reject(transaction.error ?? new Error('IndexedDB stopped the write.'))
        }),
    )
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        gaveUp = true
        try {
          running?.abort()
        } catch {
          // It finished just now, and there is nothing to stop.
        }
        forget()
        reject(new Error('IndexedDB did not answer.'))
      }, timeoutMs)
      work.then(resolve, reject).finally(() => clearTimeout(timer))
    })
  }

  return {
    async write(name, bytes) {
      await run('readwrite', (store) => store.put(bytes.slice(), name))
    },
    async read(name) {
      const found = await run('readonly', (store) => store.get(name))
      if (!ArrayBuffer.isView(found)) throw new Error('This browser no longer has that FIT file.')
      return new Uint8Array(found.buffer, found.byteOffset, found.byteLength)
    },
    async has(name) {
      return (await run('readonly', (store) => store.count(name))) > 0
    },
    async remove(name) {
      await run('readwrite', (store) => store.delete(name))
    },
    uri: async () => {
      throw new Error('A browser has no file path; read the file instead.')
    },
  }
}
