import { RECOVERY_RECORD_KEY } from './recoveryRecord'

const DATABASE_NAME = 'randomander-recovery'
const DATABASE_VERSION = 1
const OBJECT_STORE_NAME = 'records'

export type RecoveryReadResult =
  | Readonly<{ ok: true; value: string | null }>
  | Readonly<{ ok: false; error: unknown }>

export type RecoveryWriteResult =
  | Readonly<{
      ok: true
      backend: 'localStorage' | 'indexedDB'
      cleanupError?: unknown
    }>
  | Readonly<{ ok: false; error: unknown; localStorageError?: unknown }>

export type RecoveryClearResult =
  | Readonly<{ ok: true }>
  | Readonly<{ ok: false; errors: readonly unknown[] }>

let indexedDbQueue: Promise<void> = Promise.resolve()

const withIndexedDbQueue = <Value>(
  operation: () => Promise<Value>
): Promise<Value> => {
  const result = indexedDbQueue.then(operation, operation)
  indexedDbQueue = result.then(
    () => undefined,
    () => undefined
  )
  return result
}

const openDatabase = (): Promise<IDBDatabase | null> =>
  new Promise((resolve, reject) => {
    const indexedDB = globalThis.indexedDB
    if (!indexedDB) {
      resolve(null)
      return
    }

    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    } catch (error) {
      reject(error)
      return
    }

    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(OBJECT_STORE_NAME)) {
        database.createObjectStore(OBJECT_STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB could not be opened.'))
    request.onblocked = () =>
      reject(new Error('IndexedDB access is blocked by another tab.'))
  })

const runTransaction = async <Value>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<Value>
): Promise<Value | null> => {
  const database = await openDatabase()
  if (!database) return null

  try {
    return await new Promise<Value>((resolve, reject) => {
      let transaction: IDBTransaction
      let request: IDBRequest<Value>
      try {
        transaction = database.transaction(OBJECT_STORE_NAME, mode)
        request = operation(transaction.objectStore(OBJECT_STORE_NAME))
      } catch (error) {
        reject(error)
        return
      }

      let result: Value
      request.onsuccess = () => {
        result = request.result
      }
      request.onerror = () =>
        reject(request.error ?? new Error('IndexedDB request failed.'))
      transaction.oncomplete = () => resolve(result)
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('IndexedDB transaction failed.'))
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('IndexedDB transaction aborted.'))
    })
  } finally {
    database.close()
  }
}

const readIndexedDb = () =>
  runTransaction<string | undefined>(
    'readonly',
    (store) => store.get(RECOVERY_RECORD_KEY)
  ).then((value) => value ?? null)

const writeIndexedDb = async (value: string) => {
  const result = await runTransaction<IDBValidKey>(
    'readwrite',
    (store) => store.put(value, RECOVERY_RECORD_KEY)
  )
  if (result === null) {
    throw new Error('IndexedDB is unavailable for recovery persistence.')
  }
}

const clearIndexedDb = () =>
  runTransaction<undefined>(
    'readwrite',
    (store) => store.delete(RECOVERY_RECORD_KEY)
  )

export const readRecoveryRecord = async (): Promise<RecoveryReadResult> => {
  let localStorageError: unknown
  try {
    const value = globalThis.localStorage.getItem(RECOVERY_RECORD_KEY)
    if (value !== null) return { ok: true, value }
  } catch (error) {
    localStorageError = error
  }

  try {
    const value = await withIndexedDbQueue(readIndexedDb)
    if (localStorageError) {
      return value === null
        ? { ok: false, error: localStorageError }
        : { ok: true, value }
    }
    return { ok: true, value }
  } catch (error) {
    return { ok: false, error: localStorageError ?? error }
  }
}

export const writeRecoveryRecord = (
  value: string
): Promise<RecoveryWriteResult> => {
  let localStorageError: unknown
  let localStorageReadError: unknown
  let originalLocalStorageValue: string | null = null
  let hasOriginalLocalStorageValue = false
  try {
    const storage = globalThis.localStorage
    try {
      originalLocalStorageValue = storage.getItem(RECOVERY_RECORD_KEY)
      hasOriginalLocalStorageValue = true
    } catch (error) {
      localStorageReadError = error
    }
    storage.setItem(RECOVERY_RECORD_KEY, value)
    return withIndexedDbQueue(clearIndexedDb).then(
      () => ({ ok: true, backend: 'localStorage' }),
      (cleanupError) => ({
        ok: true,
        backend: 'localStorage',
        cleanupError,
      })
    )
  } catch (error) {
    localStorageError = error
  }

  return withIndexedDbQueue(() => writeIndexedDb(value)).then(
    () => {
      let cleanupError = localStorageReadError
      if (hasOriginalLocalStorageValue) {
        try {
          const storage = globalThis.localStorage
          if (storage.getItem(RECOVERY_RECORD_KEY) !== originalLocalStorageValue) {
            throw new Error(
              'A different local recovery record was written during fallback.'
            )
          }
          storage.removeItem(RECOVERY_RECORD_KEY)
          cleanupError = undefined
        } catch (error) {
          cleanupError = error
        }
      }
      return cleanupError === undefined
        ? { ok: true, backend: 'indexedDB' }
        : { ok: true, backend: 'indexedDB', cleanupError }
    },
    (error) => ({ ok: false, error, localStorageError })
  )
}

export const clearRecoveryRecordFromBothBackends =
  (): Promise<RecoveryClearResult> => {
    const errors: unknown[] = []
    try {
      globalThis.localStorage.removeItem(RECOVERY_RECORD_KEY)
    } catch (error) {
      errors.push(error)
    }

    return withIndexedDbQueue(clearIndexedDb).then(
      () =>
        errors.length === 0
          ? { ok: true }
          : { ok: false, errors: Object.freeze(errors) },
      (error) => ({
        ok: false,
        errors: Object.freeze([...errors, error]),
      })
    )
  }
