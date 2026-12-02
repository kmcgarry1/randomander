import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { NetworkError } from '../../lib/appError'
import {
  clearRecoveryRecordFromBothBackends,
  readRecoveryRecord,
  writeRecoveryRecord,
} from '../../stores/recoveryPersistence'
import {
  RECOVERY_RECORD_KEY,
  serializeRecoveryRecord,
} from '../../stores/recoveryRecord'
import { useRandomanderStore } from '../../stores/randomander'
import type { OptionsState } from '../../stores/randomander'

const createIndexedDb = (
  failure:
    | boolean
    | 'open'
    | 'blocked'
    | 'request'
    | 'transaction'
    | 'abort'
    | 'throw-open'
    | 'existing-store' = false
) => {
  const records = new Map<string, string>()
  const storeNames = new Set<string>()
  if (failure === 'existing-store') storeNames.add('records')
  const failOpen = failure === true || failure === 'open'
  const database = {
    objectStoreNames: {
      contains: (name: string) => storeNames.has(name),
    },
    createObjectStore: (name: string) => {
      storeNames.add(name)
      return {}
    },
    transaction: () => {
      const transaction: {
        objectStore: () => Record<string, (value: string, key: string) => unknown>
        oncomplete: ((event: Event) => void) | null
        onerror: ((event: Event) => void) | null
        onabort: ((event: Event) => void) | null
        error: DOMException | null
      } = {
        objectStore: () => objectStore,
        oncomplete: null,
        onerror: null,
        onabort: null,
        error: null,
      }
      const makeRequest = <Value>(action: () => Value) => {
        const request: {
          result: Value | undefined
          error: DOMException | null
          onsuccess: ((event: Event) => void) | null
          onerror: ((event: Event) => void) | null
        } = {
          result: undefined,
          error: null,
          onsuccess: null,
          onerror: null,
        }
        queueMicrotask(() => {
          if (failure === 'request') {
            request.onerror?.(new Event('error'))
            return
          }
          request.result = action()
          request.onsuccess?.(new Event('success'))
          queueMicrotask(() => {
            if (failure === 'transaction') {
              transaction.onerror?.(new Event('error'))
            } else if (failure === 'abort') {
              transaction.onabort?.(new Event('abort'))
            } else {
              transaction.oncomplete?.(new Event('complete'))
            }
          })
        })
        return request
      }
      const objectStore = {
        get: (key: string) => makeRequest(() => records.get(key)),
        put: (value: string, key: string) =>
          makeRequest(() => {
            records.set(key, value)
            return key
          }),
        delete: (key: string) =>
          makeRequest(() => {
            records.delete(key)
            return undefined
          }),
      }
      return transaction
    },
    close: vi.fn(),
  }
  let upgraded = false
  const indexedDB = {
    open: () => {
      if (failure === 'throw-open') {
        throw new DOMException('Denied', 'SecurityError')
      }
      const request: {
        result: typeof database
        error: DOMException | null
        onupgradeneeded: ((event: IDBVersionChangeEvent) => void) | null
        onsuccess: ((event: Event) => void) | null
        onerror: ((event: Event) => void) | null
        onblocked: ((event: Event) => void) | null
      } = {
        result: database,
        error: failOpen ? new DOMException('Denied', 'SecurityError') : null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      }
      queueMicrotask(() => {
        if (failure === 'blocked') {
          request.onblocked?.(new Event('blocked'))
          return
        }
        if (failOpen) {
          request.onerror?.(new Event('error'))
          return
        }
        if (!upgraded) {
          upgraded = true
          request.onupgradeneeded?.(new Event('upgradeneeded') as IDBVersionChangeEvent)
        }
        request.onsuccess?.(new Event('success'))
      })
      return request
    },
  }

  return { indexedDB, records }
}

const recoveryOptions: OptionsState = {
  colorCount: 'any',
  selectedColors: [],
  limitByDecks: false,
  maxDecks: 1000,
  twoChoices: false,
  excludeGameChangers: false,
  excludeUniversesBeyond: false,
  useRankCutoff: false,
  colorCountMode: 'up-to',
}

describe('recovery persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    setActivePinia(createPinia())
  })

  it('falls back to IndexedDB and reads the saved record after reload', async () => {
    const database = createIndexedDb()
    let localValue: string | null = 'older recovery record'
    vi.stubGlobal('indexedDB', database.indexedDB)
    vi.stubGlobal('localStorage', {
      getItem: () => localValue,
      removeItem: () => {
        localValue = null
      },
      setItem: () => {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })

    const error = new NetworkError('timeout', 'Request timed out')
    const record = serializeRecoveryRecord(error, {
      kind: 'draw',
      mode: 'commander',
      options: recoveryOptions,
    })
    await expect(writeRecoveryRecord(record)).resolves.toMatchObject({
      ok: true,
      backend: 'indexedDB',
    })
    expect(localValue).toBeNull()
    expect(database.records.get(RECOVERY_RECORD_KEY)).toBe(record)

    setActivePinia(createPinia())
    const store = useRandomanderStore()
    await vi.waitFor(() => expect(store.recoveryReady).toBe(true))
    expect(store.lastError).toMatchObject({ code: 'timeout' })
    expect(store.lastRecoveryOperation).toMatchObject({
      kind: 'draw',
      mode: 'commander',
    })
    expect(await store.clearError()).toBe(true)
    expect(database.records.has(RECOVERY_RECORD_KEY)).toBe(false)

    setActivePinia(createPinia())
    const restoredAfterClear = useRandomanderStore()
    await vi.waitFor(() => expect(restoredAfterClear.recoveryReady).toBe(true))
    expect(restoredAfterClear.lastError).toBeNull()
  })

  it('warns when an older local recovery record cannot be removed after fallback', async () => {
    const database = createIndexedDb()
    vi.stubGlobal('indexedDB', database.indexedDB)
    vi.stubGlobal('localStorage', {
      getItem: (key: string) =>
        key === RECOVERY_RECORD_KEY ? 'older recovery record' : null,
      removeItem: () => {
        throw new DOMException('Blocked', 'SecurityError')
      },
      setItem: () => {
        throw new DOMException('Full', 'QuotaExceededError')
      },
    })
    setActivePinia(createPinia())
    const store = useRandomanderStore()

    await store.setError(new NetworkError('timeout', 'Request timed out'))

    expect(database.records.has(RECOVERY_RECORD_KEY)).toBe(true)
    expect(store.persistenceNotice).toMatch(/older recovery copy could not be cleared/i)
  })

  it('clears records from localStorage and IndexedDB', async () => {
    const database = createIndexedDb()
    let localValue: string | null = 'local record'
    database.records.set(RECOVERY_RECORD_KEY, 'indexeddb record')
    vi.stubGlobal('indexedDB', database.indexedDB)
    vi.stubGlobal('localStorage', {
      getItem: () => localValue,
      removeItem: () => {
        localValue = null
      },
      setItem: () => undefined,
    })

    await expect(clearRecoveryRecordFromBothBackends()).resolves.toEqual({
      ok: true,
    })
    expect(localValue).toBeNull()
    expect(database.records.has(RECOVERY_RECORD_KEY)).toBe(false)
  })

  it('prefers a readable localStorage record and clears an older IndexedDB copy', async () => {
    const database = createIndexedDb()
    const localRecord = serializeRecoveryRecord(
      new NetworkError('timeout', 'Current recovery'),
      null
    )
    database.records.set(RECOVERY_RECORD_KEY, 'older IndexedDB record')
    let localValue: string | null = null
    vi.stubGlobal('indexedDB', database.indexedDB)
    vi.stubGlobal('localStorage', {
      getItem: () => localValue,
      removeItem: () => {
        localValue = null
      },
      setItem: (_key: string, value: string) => {
        localValue = value
      },
    })

    await expect(writeRecoveryRecord(localRecord)).resolves.toMatchObject({
      ok: true,
      backend: 'localStorage',
    })
    expect(await readRecoveryRecord()).toEqual({ ok: true, value: localRecord })
    expect(database.records.has(RECOVERY_RECORD_KEY)).toBe(false)
  })

  it('reports read failures when neither backend can provide recovery state', async () => {
    const localError = new DOMException('Denied', 'SecurityError')
    vi.stubGlobal('indexedDB', undefined)
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw localError
      },
    })

    await expect(readRecoveryRecord()).resolves.toEqual({
      ok: false,
      error: localError,
    })
  })

  it('uses the IndexedDB read failure when localStorage has no record', async () => {
    const database = createIndexedDb(true)
    vi.stubGlobal('indexedDB', database.indexedDB)
    vi.stubGlobal('localStorage', { getItem: () => null })

    await expect(readRecoveryRecord()).resolves.toMatchObject({
      ok: false,
      error: expect.any(DOMException),
    })
  })

  it('surfaces IndexedDB open, request, transaction, and abort failures', async () => {
    for (const failure of [
      'blocked',
      'request',
      'transaction',
      'abort',
      'throw-open',
    ] as const) {
      vi.stubGlobal('indexedDB', createIndexedDb(failure).indexedDB)
      vi.stubGlobal('localStorage', { getItem: () => null })

      const result = await readRecoveryRecord()
      expect(result.ok).toBe(false)
      if (result.ok) throw new Error('Expected IndexedDB reading to fail.')
      expect(result.error).toBeDefined()
    }
  })

  it('warns when localStorage cannot be inspected during IndexedDB fallback', async () => {
    const database = createIndexedDb()
    const localReadError = new DOMException('Denied', 'SecurityError')
    vi.stubGlobal('indexedDB', database.indexedDB)
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw localReadError
      },
      setItem: () => {
        throw new DOMException('Full', 'QuotaExceededError')
      },
    })

    await expect(writeRecoveryRecord('new record')).resolves.toMatchObject({
      ok: true,
      backend: 'indexedDB',
      cleanupError: localReadError,
    })
    expect(database.records.get(RECOVERY_RECORD_KEY)).toBe('new record')
  })

  it('does not remove a changed local recovery record during fallback', async () => {
    const database = createIndexedDb()
    let reads = 0
    vi.stubGlobal('indexedDB', database.indexedDB)
    vi.stubGlobal('localStorage', {
      getItem: () => {
        reads += 1
        return reads === 1 ? 'older record' : 'record written in another tab'
      },
      removeItem: () => {
        throw new Error('A newer local record must not be removed.')
      },
      setItem: () => {
        throw new DOMException('Full', 'QuotaExceededError')
      },
    })

    await expect(writeRecoveryRecord('new record')).resolves.toMatchObject({
      ok: true,
      backend: 'indexedDB',
      cleanupError: expect.any(Error),
    })
    expect(database.records.get(RECOVERY_RECORD_KEY)).toBe('new record')
  })

  it('reports cleanup failure when either backend cannot be cleared', async () => {
    vi.stubGlobal('indexedDB', createIndexedDb(true).indexedDB)
    vi.stubGlobal('localStorage', {
      getItem: () => 'persisted',
      removeItem: () => {
        throw new DOMException('Blocked', 'SecurityError')
      },
      setItem: () => undefined,
    })

    await expect(clearRecoveryRecordFromBothBackends()).resolves.toMatchObject({
      ok: false,
      errors: expect.arrayContaining([expect.any(DOMException), expect.any(DOMException)]),
    })
  })
})
