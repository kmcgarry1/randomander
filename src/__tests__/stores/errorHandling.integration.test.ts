import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { render, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import App from '../../App.vue'
import { NetworkError } from '../../lib/appError'
import { CACHE_KEY } from '../../lib/cache'
import { RuntimeDataError } from '../../lib/runtimeValidation'
import {
  DrawWorkflowNoMatchError,
  DrawWorkflowTimeoutError,
} from '../../stores/drawWorkflow'
import { RECOVERY_RECORD_KEY } from '../../stores/recoveryRecord'
import {
  PERSISTED_PARTITION_KEYS,
} from '../../stores/persistenceCoordinator'
import { useRandomanderStore, type PullRecord } from '../../stores/randomander'
import type { ScryfallCard } from '../../lib/scryfall'
import { HttpError, RequestTimeoutError } from '../../services/http'
import { ScryfallRequestError } from '../../services/scryfall'
import * as scryfallService from '../../services/scryfall'

const createCard = (): ScryfallCard => ({
  id: 'integration-card',
  name: 'Integration Card',
  scryfall_uri: 'https://scryfall.com/card/example',
  color_identity: [],
  image_uris: {
    normal: 'https://cards.scryfall.io/normal/example.jpg',
  },
})

const createRecord = (): PullRecord => ({
  id: 'integration-record',
  createdAt: '2026-08-03T12:00:00.000Z',
  mode: 'commander',
  options: {
    colorCount: 'any',
    selectedColors: [],
    limitByDecks: false,
    maxDecks: 1000,
    twoChoices: false,
    excludeGameChangers: false,
  excludeUniversesBeyond: false,
    useRankCutoff: false,
    colorCountMode: 'up-to',
  },
  cards: [createCard()],
})

const createIndexedDb = () => {
  const records = new Map<string, string>()
  const storeNames = new Set<string>()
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
        objectStore: () => {
          get: (key: string) => unknown
          put: (value: string, key: string) => unknown
          delete: (key: string) => unknown
        }
        oncomplete: ((event: Event) => void) | null
        onerror: ((event: Event) => void) | null
        onabort: ((event: Event) => void) | null
      } = {
        objectStore: () => objectStore,
        oncomplete: null,
        onerror: null,
        onabort: null,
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
          request.result = action()
          request.onsuccess?.(new Event('success'))
          queueMicrotask(() => transaction.oncomplete?.(new Event('complete')))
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
      const request: {
        result: typeof database
        error: DOMException | null
        onupgradeneeded: ((event: IDBVersionChangeEvent) => void) | null
        onsuccess: ((event: Event) => void) | null
        onerror: ((event: Event) => void) | null
        onblocked: ((event: Event) => void) | null
      } = {
        result: database,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      }
      queueMicrotask(() => {
        if (!upgraded) {
          upgraded = true
          request.onupgradeneeded?.(
            new Event('upgradeneeded') as IDBVersionChangeEvent
          )
        }
        request.onsuccess?.(new Event('success'))
      })
      return request
    },
  }

  return { indexedDB, records }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('error handling integration', () => {
  it('restores IndexedDB recovery after reload and retries through the UI', async () => {
    const database = createIndexedDb()
    const storage = globalThis.localStorage
    let attempts = 0
    const card = createCard()
    vi.stubGlobal('indexedDB', database.indexedDB)
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.getItem(key),
      removeItem: (key: string) => storage.removeItem(key),
      setItem: (key: string, value: string) => {
        if (key === RECOVERY_RECORD_KEY) {
          throw new DOMException('Full', 'QuotaExceededError')
        }
        storage.setItem(key, value)
      },
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        attempts += 1
        return Promise.resolve(
          attempts <= 3
            ? ({ ok: false, status: 500 } as Response)
            : ({ ok: true, json: async () => card } as Response)
        )
      })
    )

    const firstPinia = createPinia()
    const firstRender = render(App, { global: { plugins: [firstPinia] } })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /^randomize$/i }))
    await screen.findByRole('heading', { name: 'Server Error' })
    await vi.waitFor(() =>
      expect(database.records.has(RECOVERY_RECORD_KEY)).toBe(true)
    )

    firstRender.unmount()
    const restoredPinia = createPinia()
    const restoredStore = useRandomanderStore(restoredPinia)
    render(App, { global: { plugins: [restoredPinia] } })
    await vi.waitFor(() => expect(restoredStore.recoveryReady).toBe(true))
    expect(await screen.findByRole('heading', { name: 'Server Error' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^retry with previous filters$/i }))

    expect(await screen.findByText(/previous operation recovered successfully/i)).toBeInTheDocument()
    expect(database.records.has(RECOVERY_RECORD_KEY)).toBe(false)
    expect(restoredStore.cards[0]?.id).toBe(card.id)
  })

  it('stops a storage retry after a cross-tab change and shows conflict guidance', async () => {
    const storage = globalThis.localStorage
    vi.stubGlobal('localStorage', {
      get length() {
        return storage.length
      },
      clear: () => storage.clear(),
      getItem: (key: string) => storage.getItem(key),
      key: (index: number) => storage.key(index),
      removeItem: (key: string) => storage.removeItem(key),
      setItem: (key: string, value: string) => {
        if (key === PERSISTED_PARTITION_KEYS.saved) {
          throw new DOMException('Full', 'QuotaExceededError')
        }
        storage.setItem(key, value)
      },
    })
    const pinia = createPinia()
    const store = useRandomanderStore(pinia)
    expect(await store.saveRecord(createRecord())).toBe(false)
    expect(store.lastRecoveryOperation?.kind).toBe('storage')

    storage.setItem(PERSISTED_PARTITION_KEYS.saved, 'newer data from another tab')
    expect(await store.retryLastOperation()).toBe(false)
    expect(storage.getItem(PERSISTED_PARTITION_KEYS.saved)).toBe(
      'newer data from another tab'
    )
    expect(store.lastRecoveryOperation).toBeNull()

    render(App, { global: { plugins: [pinia] } })
    expect(
      await screen.findByRole('heading', { name: 'Storage recovery stopped' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^retry with previous filters$/i })).not.toBeInTheDocument()
  })

  it('maps workflow failure classes to actionable user-facing messages', async () => {
    const cases = [
      {
        error: new DrawWorkflowTimeoutError(1000),
        expected: /draw timed out/i,
      },
      {
        error: new DrawWorkflowNoMatchError(24),
        expected: /no legal match was found/i,
      },
      {
        error: new RequestTimeoutError(1000),
        expected: /upstream request timed out/i,
      },
      {
        error: new ScryfallRequestError('Scryfall failed', 'network'),
        expected: /scryfall upstream failure/i,
      },
      {
        error: new HttpError(404),
        expected: /edhrec upstream failure/i,
      },
      {
        error: new RuntimeDataError('edhrec', 'card.id', 'is missing'),
        expected: /edhrec data is unavailable/i,
      },
      {
        error: new RuntimeDataError('scryfall', 'card.id', 'is missing'),
        expected: /upstream data is unavailable/i,
      },
      {
        error: Object.assign(new Error('Cancelled'), { name: 'AbortError' }),
        expected: /draw cancelled/i,
      },
      { error: new Error('Unexpected failure'), expected: /unexpected failure/i },
      { error: 'Unexpected value', expected: /unable to fetch a random card/i },
    ]

    for (const { error, expected } of cases) {
      const store = useRandomanderStore(createPinia())
      vi.spyOn(scryfallService, 'fetchRandomCard').mockRejectedValueOnce(error)

      expect(await store.randomize()).toBe(false)
      expect(store.errorMessage).toMatch(expected)
    }
  })

  it('reports explicit cancellation and suppresses superseded workflow errors', async () => {
    const store = useRandomanderStore(createPinia())
    let resolveCancelled: ((card: ScryfallCard) => void) | undefined
    let requestStarted: (() => void) | undefined
    const started = new Promise<void>((resolve) => {
      requestStarted = resolve
    })
    vi.spyOn(scryfallService, 'fetchRandomCard').mockImplementationOnce(
      () =>
        new Promise<ScryfallCard>((resolve) => {
          resolveCancelled = resolve
          requestStarted?.()
        })
    )

    const cancelled = store.randomize()
    await started
    expect(store.cancelActiveRequest()).toBe(true)
    resolveCancelled?.(createCard())
    expect(await cancelled).toBe(false)
    expect(store.errorMessage).toBe('Draw cancelled.')

    let resolveSuperseded: ((card: ScryfallCard) => void) | undefined
    let supersededStarted: (() => void) | undefined
    const supersededRequestStarted = new Promise<void>((resolve) => {
      supersededStarted = resolve
    })
    const fetchRandomCard = vi.spyOn(scryfallService, 'fetchRandomCard')
    fetchRandomCard.mockImplementationOnce(
      () =>
        new Promise<ScryfallCard>((resolve) => {
          resolveSuperseded = resolve
          supersededStarted?.()
        })
    )
    fetchRandomCard.mockResolvedValueOnce(createCard())

    const oldWorkflow = store.randomize()
    await supersededRequestStarted
    expect(await store.randomize()).toBe(true)
    resolveSuperseded?.(createCard())
    expect(await oldWorkflow).toBe(false)
    expect(store.errorMessage).toBe('')

    let resolveConfigurationChange: ((card: ScryfallCard) => void) | undefined
    let configurationRequestStarted: (() => void) | undefined
    const configurationStarted = new Promise<void>((resolve) => {
      configurationRequestStarted = resolve
    })
    fetchRandomCard.mockImplementationOnce(
      () =>
        new Promise<ScryfallCard>((resolve) => {
          resolveConfigurationChange = resolve
          configurationRequestStarted?.()
        })
    )

    const configurationWorkflow = store.randomize()
    await configurationStarted
    store.options.maxDecks += 1
    resolveConfigurationChange?.(createCard())
    expect(await configurationWorkflow).toBe(false)
    expect(store.errorMessage).toBe('')
  })

  it('keeps storage mutations in memory and disables retry when coordination is unavailable', async () => {
    vi.stubGlobal('navigator', {})
    const store = useRandomanderStore(createPinia())

    expect(await store.saveRecord(createRecord())).toBe(false)
    expect(store.lastError?.metadata).toMatchObject({
      recoveryFailure: 'coordination-unavailable',
    })
    expect(store.lastRecoveryOperation).toBeNull()
    expect(store.persistenceError).toMatch(/storage is blocked/i)
  })

  it('does not retry a storage mutation when its baseline cannot be read', async () => {
    const storage = globalThis.localStorage
    const store = useRandomanderStore(createPinia())
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => {
        if (key === PERSISTED_PARTITION_KEYS.saved) {
          throw new DOMException('Denied', 'SecurityError')
        }
        return storage.getItem(key)
      },
      removeItem: (key: string) => storage.removeItem(key),
      setItem: (key: string, value: string) => storage.setItem(key, value),
    })

    expect(await store.saveRecord(createRecord())).toBe(false)
    expect(store.lastError?.metadata).toMatchObject({
      recoveryFailure: 'unverifiable',
    })
    expect(store.lastRecoveryOperation).toBeNull()
    await vi.waitFor(() =>
      expect(store.persistenceNotice).toMatch(/cannot be safely retried/i)
    )
  })

  it('reports both cache-clear failure types and retains recovery state', async () => {
    const storage = globalThis.localStorage
    for (const [name, code] of [
      ['QuotaExceededError', 'quota-exceeded'],
      ['SecurityError', 'write-failed'],
    ] as const) {
      vi.stubGlobal('localStorage', storage)
      const store = useRandomanderStore(createPinia())
      await store.setError(new NetworkError('timeout', 'Request timed out'))
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => storage.getItem(key),
        removeItem: (key: string) => storage.removeItem(key),
        setItem: (key: string, value: string) => {
          if (key === CACHE_KEY) {
            throw new DOMException('Blocked', name)
          }
          storage.setItem(key, value)
        },
      })

      expect(await store.clearCacheAndRetry()).toBe(false)
      expect(store.lastError?.code).toBe(code)
      expect(store.lastRecoveryOperation).toBeNull()
    }
  })

  it('clears cached responses before retry and resets recovered state', async () => {
    const store = useRandomanderStore(createPinia())
    expect(await store.clearCacheAndRetry()).toBe(false)
    expect(await store.retryLastOperation()).toBe(false)

    await store.setError(new NetworkError('timeout', 'Request timed out'))
    vi.spyOn(scryfallService, 'fetchRandomCard').mockResolvedValueOnce(
      createCard()
    )

    expect(await store.clearCacheAndRetry()).toBe(true)
    expect(store.lastError).toBeNull()
    expect(store.cards[0]?.id).toBe(createCard().id)

    await store.setError(new NetworkError('timeout', 'Request timed out'))
    expect(await store.resetState()).toBe(true)
    expect(store.lastError).toBeNull()
    expect(store.cards).toEqual([])
  })

  it('preserves the error when reset cannot clear cache or recovery state', async () => {
    const storage = globalThis.localStorage
    for (const failedKey of [CACHE_KEY, RECOVERY_RECORD_KEY]) {
      vi.stubGlobal('localStorage', storage)
      const store = useRandomanderStore(createPinia())
      const error = new NetworkError('timeout', 'Request timed out')
      await store.setError(error)
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => storage.getItem(key),
        removeItem: (key: string) => {
          if (key === failedKey) {
            throw new DOMException('Blocked', 'SecurityError')
          }
          storage.removeItem(key)
        },
        setItem: (key: string, value: string) => storage.setItem(key, value),
      })

      expect(await store.resetState()).toBe(false)
      expect(store.lastError).not.toBeNull()
    }
  })

  it('guards empty, duplicate, and already-saved collection operations', async () => {
    const store = useRandomanderStore(createPinia())
    const record = createRecord()

    expect(store.cancelActiveRequest()).toBe(false)
    expect(await store.saveCurrent()).toBe(false)
    expect(await store.clearHistory()).toBe(false)
    expect(await store.clearSaved()).toBe(false)

    expect(await store.addHistory(record)).toBe(true)
    expect(await store.addHistory(record)).toBe(true)
    expect(store.history).toHaveLength(1)
    expect(await store.clearHistory()).toBe(true)
    expect(await store.clearHistory()).toBe(false)

    store.cards = [createCard()]
    expect(await store.saveCurrent()).toBe(true)
    expect(await store.saveCurrent()).toBe(false)
    expect(await store.saveRecord(record)).toBe(false)
    expect(await store.removeSaved('missing-record')).toBe(false)
    expect(await store.removeSaved(store.saved[0]!.id)).toBe(true)
    expect(await store.clearSaved()).toBe(false)
  })
})
