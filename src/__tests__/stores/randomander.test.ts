import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import {
  useRandomanderStore,
  type OptionsState,
  type PullRecord,
} from '../../stores/randomander'
import type { ScryfallCard } from '../../lib/scryfall'
import {
  PERSISTED_PARTITION_KEYS,
  decodePartitionEnvelope,
} from '../../stores/persistenceCoordinator'
import { CACHE_KEY, clearCache, setCachedValue } from '../../lib/cache'
import { NetworkError, ValidationError } from '../../lib/appError'
import * as scryfallService from '../../services/scryfall'

const options: OptionsState = {
  colorCount: 'any',
  selectedColors: ['W'],
  limitByDecks: false,
  maxDecks: 1000,
  twoChoices: true,
  excludeGameChangers: false,
  excludeUniversesBeyond: false,
  useRankCutoff: false,
  colorCountMode: 'up-to',
}

const createCard = (id: string): ScryfallCard => ({
  id,
  name: `Card ${id}`,
  scryfall_uri: `https://scryfall.com/card/test/${id}`,
  type_line: 'Legendary Creature — Human Wizard',
  oracle_text: 'Original rules text.',
  color_identity: ['W'],
  image_uris: { normal: `https://cards.scryfall.io/${id}.jpg` },
  card_faces: [
    {
      name: `Face ${id}`,
      type_line: 'Legendary Creature — Human Wizard',
      oracle_text: 'Original face rules text.',
    },
  ],
})

const createChoiceRecord = (): PullRecord => ({
  id: 'record-1',
  createdAt: '2026-08-03T12:00:00.000Z',
  mode: 'commander',
  options: { ...options, selectedColors: [...options.selectedColors] },
  cards: [],
  choices: [{ id: 'choice-1', cards: [createCard('one')] }],
})

const createRecord = (id: string): PullRecord => ({
  id: `record-${id}`,
  createdAt: '2026-08-03T12:00:00.000Z',
  mode: 'commander',
  options: { ...options, selectedColors: [...options.selectedColors] },
  cards: [createCard(id)],
})

const createControlledStorage = () => {
  const values = new Map<string, string>()
  let rejectedSetKey: string | null = null
  let rejectedRemoveKey: string | null = null
  const storage = {
    get length() {
      return values.size
    },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => {
      if (key === rejectedRemoveKey) {
        throw new DOMException('Blocked', 'SecurityError')
      }
      values.delete(key)
    },
    setItem: (key: string, value: string) => {
      if (key === rejectedSetKey) {
        throw new DOMException('Full', 'QuotaExceededError')
      }
      values.set(key, value)
    },
  } satisfies Storage

  return {
    storage,
    values,
    rejectSet: (key: string | null) => {
      rejectedSetKey = key
    },
    rejectRemove: (key: string | null) => {
      rejectedRemoveKey = key
    },
  }
}

describe('Randomander record snapshots', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('detaches History from the record supplied by its caller', async () => {
    const store = useRandomanderStore()
    const record = createChoiceRecord()

    await store.addHistory(record)
    record.options.selectedColors.push('U')
    record.choices?.[0]?.cards.push(createCard('two'))
    if (record.choices?.[0]?.cards[0]?.card_faces?.[0]) {
      record.choices[0].cards[0].card_faces[0].oracle_text = 'Mutated.'
    }

    expect(store.history[0]?.options.selectedColors).toEqual(['W'])
    expect(store.history[0]?.choices?.[0]?.cards).toHaveLength(1)
    expect(
      store.history[0]?.choices?.[0]?.cards[0]?.card_faces?.[0]?.oracle_text
    ).toBe('Original face rules text.')
  })

  it('keeps History, Saved, and a loaded current pull independent', async () => {
    const store = useRandomanderStore()
    const record = createChoiceRecord()

    await store.addHistory(record)
    await store.saveRecord(record)
    const savedRecord = store.saved[0]
    expect(savedRecord).toBeDefined()
    if (!savedRecord) return

    store.loadRecord(savedRecord)
    store.choices[0]?.cards.push(createCard('two'))
    store.options.selectedColors.push('U')

    expect(store.saved[0]?.choices?.[0]?.cards).toHaveLength(1)
    expect(store.saved[0]?.options.selectedColors).toEqual(['W'])
    expect(store.history[0]?.choices?.[0]?.cards).toHaveLength(1)
    expect(store.history[0]).not.toBe(store.saved[0])
    expect(store.choices).not.toBe(store.saved[0]?.choices)
  })

  it('does not claim a pull is Saved when durable storage fails', async () => {
    let quotaExceeded = true
    const values = new Map<string, string>()
    const storage = {
      get length() {
        return values.size
      },
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => {
        if (quotaExceeded) throw new DOMException('Full', 'QuotaExceededError')
        values.set(key, value)
      },
    } satisfies Storage
    vi.stubGlobal('localStorage', storage)
    setActivePinia(createPinia())
    const store = useRandomanderStore()
    const record = createChoiceRecord()

    expect(await store.saveRecord(record)).toBe(false)
    expect(store.saved).toHaveLength(0)
    expect(store.persistenceError).toMatch(/storage is full/i)

    quotaExceeded = false
    expect(await store.retryPersistence()).toBe(true)
    expect(store.persistenceError).toBe('')
    expect(store.persistenceNotice).toMatch(/saved/i)
    expect(values.get(PERSISTED_PARTITION_KEYS.saved)).toBeTruthy()
  })

  it('evicts disposable cache before retrying durable personal state', async () => {
    const record = createChoiceRecord()
    const values = new Map<string, string>([
      [
        'randomander:state:v2',
        JSON.stringify({ history: [record], saved: [record] }),
      ],
      [
        'randomander:cache:v1',
        JSON.stringify({
          entries: {
            large: {
              value: 'x'.repeat(5_000),
              expiresAt: Date.now() + 60_000,
              updatedAt: Date.now(),
            },
          },
        }),
      ],
    ])
    // Fit durable envelopes plus the additive option; the 5 KB cache must still be evicted.
    const byteLimit = 4_500
    const storage = {
      get length() {
        return values.size
      },
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => {
        const next = new Map(values)
        next.set(key, value)
        const totalBytes = [...next.values()].reduce(
          (total, entry) => total + new TextEncoder().encode(entry).byteLength,
          0
        )
        if (totalBytes > byteLimit) {
          throw new DOMException('Full', 'QuotaExceededError')
        }
        values.set(key, value)
      },
    } satisfies Storage
    vi.stubGlobal('localStorage', storage)
    setActivePinia(createPinia())

    const store = useRandomanderStore()
    await store.retryPersistence()

    expect(store.persistenceError).toBe('')
    expect(store.history).toHaveLength(1)
    expect(store.saved).toHaveLength(1)
    expect(JSON.parse(values.get('randomander:cache:v1') ?? '{}')).toEqual({
      version: 1,
      entries: {},
    })
    const saved = decodePartitionEnvelope(
      JSON.parse(values.get(PERSISTED_PARTITION_KEYS.saved) ?? 'null'),
      'saved'
    )
    expect(saved.ok && saved.envelope.value).toHaveLength(1)
    expect(values.has(PERSISTED_PARTITION_KEYS.preferences)).toBe(true)
    expect(values.has(PERSISTED_PARTITION_KEYS.history)).toBe(true)
    expect(values.has(PERSISTED_PARTITION_KEYS.saved)).toBe(true)
    expect(values.has('randomander:state:v2')).toBe(false)
  })

  it('surfaces malformed persisted JSON without overwriting it on startup', () => {
    localStorage.setItem('randomander:state:v2', '{not-json')

    const store = useRandomanderStore()

    expect(store.history).toEqual([])
    expect(store.saved).toEqual([])
    expect(store.persistenceError).toMatch(/could not be read/i)
    expect(localStorage.getItem('randomander:state:v2')).toBe('{not-json')
  })

  it('does not overwrite a future persisted-state version on startup', () => {
    const futureState = JSON.stringify({ version: 999, history: ['future'] })
    localStorage.setItem('randomander:state:v2', futureState)

    const store = useRandomanderStore()

    expect(store.mode).toBe('commander')
    expect(store.history).toEqual([])
    expect(store.persistenceError).toMatch(/could not be read/i)
    expect(localStorage.getItem('randomander:state:v2')).toBe(futureState)
  })

  it('rejects a 41st Saved record unless replacement is explicit', async () => {
    const store = useRandomanderStore()
    for (let index = 0; index < 40; index += 1) {
      expect(await store.saveRecord(createRecord(String(index)))).toBe(true)
    }

    const atCapacity = store.saved.map((record) => record.id)
    expect(await store.saveRecord(createRecord('40'))).toBe(false)
    expect(store.saved.map((record) => record.id)).toEqual(atCapacity)

    expect(
      await store.saveRecord(createRecord('40'), { replaceOldest: true })
    ).toBe(true)
    expect(store.saved).toHaveLength(40)
    expect(store.saved[0]?.id).toBe('record-40')
    expect(store.saved.some((record) => record.id === 'record-0')).toBe(false)
  })

  it('rolls back remove and clear mutations when persistence fails', async () => {
    let rejectWrites = false
    const values = new Map<string, string>()
    const storage = {
      get length() {
        return values.size
      },
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => {
        if (rejectWrites) throw new Error('Storage write failed')
        values.set(key, value)
      },
    } satisfies Storage
    vi.stubGlobal('localStorage', storage)
    setActivePinia(createPinia())
    const store = useRandomanderStore()
    const historyRecord = createRecord('history')
    const savedRecord = createRecord('saved')
    await store.addHistory(historyRecord)
    expect(await store.saveRecord(savedRecord)).toBe(true)
    rejectWrites = true

    expect(await store.removeSaved(savedRecord.id)).toBe(false)
    expect(store.saved.map((record) => record.id)).toEqual([savedRecord.id])
    expect(await store.clearHistory()).toBe(false)
    expect(store.history.map((record) => record.id)).toEqual([historyRecord.id])
    expect(await store.clearSaved()).toBe(false)
    expect(store.saved.map((record) => record.id)).toEqual([savedRecord.id])
    expect(store.persistenceError).toMatch(/could not save/i)
  })

  it('clears both storage keys without a watcher rewriting them, then resumes persistence', async () => {
    const store = useRandomanderStore()
    await store.addHistory(createRecord('history'))
    expect(await store.saveRecord(createRecord('saved'))).toBe(true)
    store.openSettingsPanel()
    localStorage.setItem(
      'randomander:cache:v1',
      JSON.stringify({ version: 1, entries: {} })
    )

    expect(await store.clearAllLocalData()).toBe(true)
    expect(store.activePanel).toBeNull()
    expect(store.history).toEqual([])
    expect(store.saved).toEqual([])
    expect(localStorage.getItem('randomander:state:v2')).toBeNull()
    expect(localStorage.getItem(PERSISTED_PARTITION_KEYS.preferences)).toBeNull()
    expect(localStorage.getItem(PERSISTED_PARTITION_KEYS.history)).toBeNull()
    expect(localStorage.getItem(PERSISTED_PARTITION_KEYS.saved)).toBeNull()
    expect(localStorage.getItem('randomander:cache:v1')).toBeNull()

    await nextTick()
    expect(localStorage.getItem('randomander:state:v2')).toBeNull()
    expect(localStorage.getItem('randomander:cache:v1')).toBeNull()

    store.theme = 'dark'
    expect(await store.retryPersistence()).toBe(true)
    const preferences = decodePartitionEnvelope(
      JSON.parse(
        localStorage.getItem(PERSISTED_PARTITION_KEYS.preferences) ?? 'null'
      ),
      'preferences'
    )
    expect(preferences.ok && preferences.envelope.value.theme).toBe('dark')
  })

  it('keeps personal state in memory when clear-all only clears the disposable cache', async () => {
    let rejectStateRemoval = true
    const values = new Map<string, string>()
    const storage = {
      get length() {
        return values.size
      },
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => {
        if (rejectStateRemoval && key === 'randomander:state:v2') {
          throw new DOMException('Blocked', 'SecurityError')
        }
        values.delete(key)
      },
      setItem: (key: string, value: string) => values.set(key, value),
    } satisfies Storage
    vi.stubGlobal('localStorage', storage)
    setActivePinia(createPinia())
    const store = useRandomanderStore()
    const historyRecord = createRecord('history')
    const savedRecord = createRecord('saved')
    await store.addHistory(historyRecord)
    expect(await store.saveRecord(savedRecord)).toBe(true)
    values.set(
      'randomander:cache:v1',
      JSON.stringify({ version: 1, entries: {} })
    )

    expect(await store.clearAllLocalData()).toBe(false)
    expect(store.history.map((record) => record.id)).toEqual([historyRecord.id])
    expect(store.saved.map((record) => record.id)).toEqual([savedRecord.id])
    expect(values.has(PERSISTED_PARTITION_KEYS.history)).toBe(true)
    expect(values.has(PERSISTED_PARTITION_KEYS.saved)).toBe(true)
    expect(values.has('randomander:cache:v1')).toBe(false)
    expect(store.persistenceError).toMatch(
      /cached responses were cleared.*history.*saved pulls remain/i
    )

    rejectStateRemoval = false
    expect(await store.retryPersistence()).toBe(true)
    await nextTick()
    expect(store.history).toEqual([])
    expect(store.saved).toEqual([])
    expect(values.has('randomander:state:v2')).toBe(false)
    expect(values.has(PERSISTED_PARTITION_KEYS.preferences)).toBe(false)
    expect(values.has(PERSISTED_PARTITION_KEYS.history)).toBe(false)
    expect(values.has(PERSISTED_PARTITION_KEYS.saved)).toBe(false)
    expect(values.has('randomander:cache:v1')).toBe(false)
  })

  it('restores and retries a failed History write after store recreation', async () => {
    let rejectHistoryWrites = true
    const values = new Map<string, string>()
    const storage = {
      get length() {
        return values.size
      },
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => {
        if (rejectHistoryWrites && key === PERSISTED_PARTITION_KEYS.history) {
          throw new DOMException('Full', 'QuotaExceededError')
        }
        values.set(key, value)
      },
    } satisfies Storage
    vi.stubGlobal('localStorage', storage)
    setActivePinia(createPinia())
    const store = useRandomanderStore()
    const record = createRecord('recovered-history')

    expect(await store.addHistory(record)).toBe(false)
    expect(store.lastRecoveryOperation).toMatchObject({
      kind: 'storage',
      operation: 'add-history',
      affectedTargets: [CACHE_KEY, PERSISTED_PARTITION_KEYS.history],
    })

    setActivePinia(createPinia())
    const restored = useRandomanderStore()
    expect(restored.history).toEqual([])
    expect(restored.lastRecoveryOperation).toMatchObject({
      kind: 'storage',
      operation: 'add-history',
      input: { record: { id: record.id } },
    })

    rejectHistoryWrites = false
    expect(await restored.retryLastOperation()).toBe(true)
    expect(restored.history.map((item) => item.id)).toEqual([record.id])
    expect(values.has(PERSISTED_PARTITION_KEYS.history)).toBe(true)
    expect(values.has('randomander:state:v3:error')).toBe(false)
  })

  it('records and safely replays known partial effects from clear-all', async () => {
    let rejectLegacyRemoval = false
    const values = new Map<string, string>()
    const storage = {
      get length() {
        return values.size
      },
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => {
        if (rejectLegacyRemoval && key === 'randomander:state:v2') {
          throw new DOMException('Blocked', 'SecurityError')
        }
        values.delete(key)
      },
      setItem: (key: string, value: string) => values.set(key, value),
    } satisfies Storage
    vi.stubGlobal('localStorage', storage)
    setActivePinia(createPinia())
    const store = useRandomanderStore()
    await clearCache()
    await store.addHistory(createRecord('partial-history'))
    await store.saveRecord(createRecord('partial-saved'))
    await setCachedValue('partial-cache', { id: 'cached' }, 60_000, 10)
    rejectLegacyRemoval = true

    expect(await store.clearAllLocalData()).toBe(false)
    expect(store.lastRecoveryOperation).toMatchObject({
      kind: 'storage',
      operation: 'clear-all-local-data',
      knownPartialEffects: [CACHE_KEY],
    })

    rejectLegacyRemoval = false
    expect(await store.retryLastOperation()).toBe(true)
    expect(store.history).toEqual([])
    expect(store.saved).toEqual([])
    expect(values.has(CACHE_KEY)).toBe(false)
    expect(values.has(PERSISTED_PARTITION_KEYS.history)).toBe(false)
    expect(values.has(PERSISTED_PARTITION_KEYS.saved)).toBe(false)
  })

  it('captures and replays save, remove, clear, and cache operations', async () => {
    const controlledStorage = createControlledStorage()
    vi.stubGlobal('localStorage', controlledStorage.storage)
    setActivePinia(createPinia())
    const store = useRandomanderStore()
    await clearCache()

    const savedRecord = createRecord('storage-replay')
    controlledStorage.rejectSet(PERSISTED_PARTITION_KEYS.saved)
    expect(await store.saveRecord(savedRecord)).toBe(false)
    expect(store.lastRecoveryOperation).toMatchObject({
      kind: 'storage',
      operation: 'save-record',
      input: { record: { id: savedRecord.id }, saveOptions: {} },
    })
    controlledStorage.rejectSet(null)
    expect(await store.retryLastOperation()).toBe(true)

    controlledStorage.rejectSet(PERSISTED_PARTITION_KEYS.saved)
    expect(await store.removeSaved(savedRecord.id)).toBe(false)
    expect(store.lastRecoveryOperation).toMatchObject({
      kind: 'storage',
      operation: 'remove-saved',
      input: { id: savedRecord.id },
    })
    controlledStorage.rejectSet(null)
    expect(await store.retryLastOperation()).toBe(true)
    expect(store.saved).toEqual([])

    const historyRecord = createRecord('history-replay')
    await store.addHistory(historyRecord)
    controlledStorage.rejectSet(PERSISTED_PARTITION_KEYS.history)
    expect(await store.clearHistory()).toBe(false)
    expect(store.lastRecoveryOperation).toMatchObject({
      kind: 'storage',
      operation: 'clear-history',
      input: null,
    })
    controlledStorage.rejectSet(null)
    expect(await store.retryLastOperation()).toBe(true)
    expect(store.history).toEqual([])

    await store.saveRecord(savedRecord)
    controlledStorage.rejectSet(PERSISTED_PARTITION_KEYS.saved)
    expect(await store.clearSaved()).toBe(false)
    expect(store.lastRecoveryOperation).toMatchObject({
      kind: 'storage',
      operation: 'clear-saved',
      input: null,
    })
    controlledStorage.rejectSet(null)
    expect(await store.retryLastOperation()).toBe(true)
    expect(store.saved).toEqual([])

    await setCachedValue('cache-replay', { id: 'cached' }, 60_000, 10)
    controlledStorage.rejectRemove(CACHE_KEY)
    expect(await store.clearNetworkCache()).toBe(false)
    expect(store.lastRecoveryOperation).toMatchObject({
      kind: 'storage',
      operation: 'clear-network-cache',
      input: null,
    })
    controlledStorage.rejectRemove(null)
    expect(await store.retryLastOperation()).toBe(true)
    expect(controlledStorage.values.has(CACHE_KEY)).toBe(false)
  })
})

describe('Randomander state transitions', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('transitions between draw modes', () => {
    const store = useRandomanderStore()
    expect(store.mode).toBe('commander')

    store.mode = 'spark'
    expect(store.mode).toBe('spark')

    store.mode = 'partner'
    expect(store.mode).toBe('partner')
  })

  it('transitions between active panels', () => {
    const store = useRandomanderStore()
    expect(store.activePanel).toBeNull()

    store.openOptions()
    expect(store.activePanel).toBe('filters')

    store.openHistoryPanel()
    expect(store.activePanel).toBe('history')

    store.openSavedPanel()
    expect(store.activePanel).toBe('saved')

    store.openSettingsPanel()
    expect(store.activePanel).toBe('settings')

    store.closePanel()
    expect(store.activePanel).toBeNull()
  })

  it('handles theme transitions', () => {
    const store = useRandomanderStore()
    expect(store.theme).toBe('system')

    store.theme = 'light'
    expect(store.theme).toBe('light')

    store.theme = 'dark'
    expect(store.theme).toBe('dark')
  })

  it('manages metadata loading state', async () => {
    const store = useRandomanderStore()
    // Check that metadata state lookup exists
    expect(store.metadataStateLookup).toBeDefined()
  })

  it('handles choice record state transitions', () => {
    const store = useRandomanderStore()
    expect(store.choices).toEqual([])

    const choice1 = { id: 'choice-1', cards: [createCard('one')] }
    store.choices.push(choice1)
    expect(store.choices).toHaveLength(1)

    const choice2 = { id: 'choice-2', cards: [createCard('two')] }
    store.choices.push(choice2)
    expect(store.choices).toHaveLength(2)

    store.choices = []
    expect(store.choices).toEqual([])
  })

  it('manages result groups state', () => {
    const store = useRandomanderStore()
    expect(store.choices).toEqual([])

    const choice1 = { id: 'choice-1', cards: [createCard('one')] }
    store.choices.push(choice1)
    expect(store.choices).toHaveLength(1)
  })

  it('handles loading a record from saved collection', async () => {
    const store = useRandomanderStore()
    const record = createRecord('test')
    await store.saveRecord(record)

    store.loadRecord(store.saved[0]!)
    expect(store.mode).toBe(record.mode)
    expect(store.choices).toBeDefined()
  })

  it('manages history collection limit', async () => {
    const store = useRandomanderStore()
    for (let i = 0; i < 50; i++) {
      await store.addHistory(createRecord(String(i)))
    }

    expect(store.history.length).toBeLessThanOrEqual(40)
  })

  it('manages saved collection limit', async () => {
    const store = useRandomanderStore()
    for (let i = 0; i < 50; i++) {
      await store.saveRecord(createRecord(String(i)))
    }

    expect(store.saved.length).toBeLessThanOrEqual(40)
  })

  it('handles color filter state changes', () => {
    const store = useRandomanderStore()
    store.options.colorCount = 'any'
    expect(store.options.colorCount).toBe('any')

    store.options.colorCount = '3'
    expect(store.options.colorCount).toBe('3')

    store.options.selectedColors = ['W', 'U', 'B']
    expect(store.options.selectedColors).toEqual(['W', 'U', 'B'])
  })

  it('manages display settings state', () => {
    const store = useRandomanderStore()
    expect(store.display).toBeDefined()
    expect(typeof store.display.showHeader).toBe('boolean')

    const originalValue = store.display.showHeader
    store.display.showHeader = !originalValue
    expect(store.display.showHeader).toBe(!originalValue)
  })

  it('manages cache settings state', () => {
    const store = useRandomanderStore()
    expect(store.cacheSettings).toBeDefined()
    expect(typeof store.cacheSettings.enabled).toBe('boolean')

    const originalEnabled = store.cacheSettings.enabled
    store.cacheSettings.enabled = !originalEnabled
    expect(store.cacheSettings.enabled).toBe(!originalEnabled)
  })

  it('handles performance settings changes', () => {
    const store = useRandomanderStore()
    expect(store.performance).toBeDefined()

    if (store.performance) {
      store.performance.reduceMotion = true
      expect(store.performance.reduceMotion).toBe(true)
    }
  })

  it('recovers from corrupted choices state', () => {
    const store = useRandomanderStore()
    store.choices = [{ id: 'choice-1', cards: [createCard('one')] }]

    store.choices = []
    expect(store.choices).toEqual([])

    store.choices.push({ id: 'choice-2', cards: [createCard('two')] })
    expect(store.choices).toHaveLength(1)
  })

  it('maintains independence between result groups', () => {
    const store = useRandomanderStore()
    store.choices = [
      { id: 'group-1', cards: [createCard('card-1')] },
      { id: 'group-2', cards: [createCard('card-2')] },
    ]

    const groups = store.choices.map((c) => c.cards)
    expect(groups).toHaveLength(2)
    expect(groups[0]).not.toBe(groups[1])
  })

  describe('error state management', () => {
    it('stores error in lastError and errorHistory on setError', () => {
      localStorage.clear()
      const store = useRandomanderStore()
      const error = new ValidationError(
        'schema-mismatch',
        'Test validation error'
      )

      store.setError(error)

      expect(store.lastError).toBe(error)
      expect(store.errorHistory.length).toBe(1)
      expect(store.errorHistory[0]).toBe(error)
    })

    it('persists error to localStorage on setError', () => {
      localStorage.clear()
      const store = useRandomanderStore()
      const error = new ValidationError(
        'schema-mismatch',
        'Test validation error'
      )

      store.setError(error)

      const persisted = localStorage.getItem('randomander:state:v3:error')
      expect(persisted).toBeTruthy()
      const parsed = JSON.parse(persisted!)
      expect(parsed.schema).toBe('randomander-recovery')
      expect(parsed.error.type).toBe('validation')
      expect(parsed.error.code).toBe('schema-mismatch')
      expect(parsed.operation.kind).toBe('draw')
    })

    it('restores and retries a validated draw after store recreation', async () => {
      localStorage.clear()
      const store = useRandomanderStore()
      const error = new ValidationError('schema-mismatch', 'Test validation error')

      store.setError(error)
      setActivePinia(createPinia())

      const restored = useRandomanderStore()
      expect(restored.lastError).toMatchObject({
        type: 'validation',
        code: 'schema-mismatch',
        message: 'Test validation error',
      })
      expect(restored.lastRecoveryOperation).toMatchObject({
        kind: 'draw',
        mode: 'commander',
      })
      vi.spyOn(scryfallService, 'fetchRandomCard').mockResolvedValue(
        createCard('restored-retry')
      )

      expect(await restored.retryLastOperation()).toBe(true)
      expect(restored.cards[0]?.id).toBe('restored-retry')
    })

    it('restores and retries partner and choice operations after reload', async () => {
      const primary: ScryfallCard = {
        ...createCard('partner-primary'),
        oracle_text: 'Partner',
        keywords: ['Partner'],
      }
      const partner: ScryfallCard = {
        ...createCard('partner-result'),
        oracle_text: 'Partner',
        keywords: ['Partner'],
      }
      vi.spyOn(scryfallService, 'fetchRandomCard')
        .mockRejectedValueOnce(
          new NetworkError('connection-failed', 'Request failed')
        )
        .mockResolvedValueOnce(partner)
        .mockRejectedValueOnce(
          new NetworkError('connection-failed', 'Request failed')
        )
        .mockResolvedValueOnce(partner)
        .mockRejectedValueOnce(
          new NetworkError('connection-failed', 'Request failed')
        )
        .mockResolvedValueOnce({
          ...createCard('background-commander'),
          oracle_text: 'Choose a Background',
        })

      const primaryStore = useRandomanderStore()
      primaryStore.mode = 'partner'
      primaryStore.cards = [primary]
      expect(await primaryStore.randomizePartnerForPrimary()).toBe(false)
      expect(primaryStore.lastRecoveryOperation).toMatchObject({
        kind: 'partner-primary',
        primary: { id: primary.id },
      })

      setActivePinia(createPinia())
      const restoredPrimary = useRandomanderStore()
      expect(await restoredPrimary.retryLastOperation()).toBe(true)
      expect(restoredPrimary.cards.map((card) => card.id)).toEqual([
        primary.id,
        partner.id,
      ])

      restoredPrimary.mode = 'partner'
      restoredPrimary.choices = [{ id: 'choice-1', cards: [primary] }]
      expect(await restoredPrimary.randomizePartnerForChoice(0)).toBe(false)
      expect(restoredPrimary.lastRecoveryOperation).toMatchObject({
        kind: 'partner-choice',
        choiceIndex: 0,
        choices: [{ id: 'choice-1', cards: [{ id: primary.id }] }],
      })

      setActivePinia(createPinia())
      const restoredChoice = useRandomanderStore()
      expect(await restoredChoice.retryLastOperation()).toBe(true)
      expect(
        restoredChoice.choices[0]?.cards.map((card) => card.id)
      ).toEqual([primary.id, partner.id])

      const background: ScryfallCard = {
        ...createCard('background'),
        type_line: 'Enchantment — Background',
        oracle_text: 'Background rules text.',
      }
      const backgroundStore = useRandomanderStore()
      backgroundStore.cards = [background]
      expect(
        await backgroundStore.randomizeCommanderForBackground()
      ).toBe(false)
      expect(backgroundStore.lastRecoveryOperation).toMatchObject({
        kind: 'commander-for-background',
        background: { id: background.id },
      })

      setActivePinia(createPinia())
      const restoredBackground = useRandomanderStore()
      expect(await restoredBackground.retryLastOperation()).toBe(true)
      expect(restoredBackground.cards.map((card) => card.id)).toEqual([
        'background-commander',
        background.id,
      ])
    })

    it('maintains error history limit of 10 entries', () => {
      localStorage.clear()
      const store = useRandomanderStore()

      for (let i = 0; i < 15; i++) {
        const error = new ValidationError(
          'schema-mismatch',
          `Error ${i}`
        )
        store.setError(error)
      }

      expect(store.errorHistory.length).toBe(10)
      // Most recent error should be at index 0
      expect(store.errorHistory[0]?.message).toBe('Error 14')
      // Oldest error should be at index 9
      expect(store.errorHistory[9]?.message).toBe('Error 5')
    })

    it('clears error on clearError', async () => {
      localStorage.clear()
      const store = useRandomanderStore()
      const error = new ValidationError(
        'schema-mismatch',
        'Test error'
      )

      store.setError(error)
      expect(store.lastError).not.toBeNull()

      await store.clearError()

      expect(store.lastError).toBeNull()
      expect(localStorage.getItem('randomander:state:v3:error')).toBeNull()
    })

    it('removes persisted error from localStorage on clearError', async () => {
      localStorage.clear()
      const store = useRandomanderStore()
      const error = new ValidationError(
        'schema-mismatch',
        'Test error'
      )

      store.setError(error)
      expect(localStorage.getItem('randomander:state:v3:error')).toBeTruthy()

      await store.clearError()

      expect(localStorage.getItem('randomander:state:v3:error')).toBeNull()
    })

    it('reports an error persistence failure without losing in-memory recovery state', async () => {
      const store = useRandomanderStore()
      const error = new ValidationError('schema-mismatch', 'Test error')
      vi.stubGlobal('localStorage', {
        setItem: () => {
          throw new DOMException('Blocked', 'SecurityError')
        },
      })

      await store.setError(error)

      expect(store.lastError).toBe(error)
      expect(store.errorHistory[0]).toBe(error)
      expect(store.persistenceNotice).toMatch(/could not be saved/i)
    })

    it('preserves the error and reports when persisted recovery cannot be cleared', async () => {
      const store = useRandomanderStore()
      const error = new ValidationError('schema-mismatch', 'Test error')
      store.setError(error)
      vi.stubGlobal('localStorage', {
        removeItem: () => {
          throw new DOMException('Blocked', 'SecurityError')
        },
      })

      await store.clearError()

      expect(store.lastError).toBe(error)
      expect(store.persistenceNotice).toMatch(/may reappear after reload/i)
    })

    it('handles retryLastOperation when no error exists', async () => {
      const store = useRandomanderStore()
      vi.spyOn(store, 'randomize').mockResolvedValue(true)

      store.lastError = null
      await store.retryLastOperation()

      expect(store.randomize).not.toHaveBeenCalled()
    })

    it('clears error on successful retryLastOperation', async () => {
      const store = useRandomanderStore()
      const error = new ValidationError(
        'schema-mismatch',
        'Test error'
      )

      store.setError(error)
      expect(store.lastError).not.toBeNull()

      vi.spyOn(scryfallService, 'fetchRandomCard').mockResolvedValue(
        createCard('retry')
      )
      await store.retryLastOperation()

      expect(store.lastError).toBeNull()
    })

    it('retains error state when retry does not succeed', async () => {
      const store = useRandomanderStore()
      const error = new ValidationError('schema-mismatch', 'Test validation error')
      store.setError(error)
      vi.spyOn(scryfallService, 'fetchRandomCard').mockRejectedValue(
        new Error('Retry failed')
      )

      await store.retryLastOperation()

      expect(store.lastError).toBe(error)
    })

    it('stores classified errors reported by the draw workflow', async () => {
      const store = useRandomanderStore()
      const error = new NetworkError('timeout', 'Request timed out')
      vi.spyOn(scryfallService, 'fetchRandomCard').mockRejectedValue(error)

      expect(await store.randomize()).toBe(false)
      expect(store.lastError).toBe(error)
      expect(error.operationId).toBeTruthy()
    })
  })
})
