import { describe, expect, it } from 'vitest'
import {
  CacheError,
  NetworkError,
  StorageError,
  ValidationError,
} from '../../lib/appError'
import type { ScryfallCard } from '../../lib/scryfall'
import {
  decodeRecoveryOperation,
  decodeRecoveryRecord,
  serializeRecoveryRecord,
  type RecoveryOperationDescriptor,
} from '../../stores/recoveryRecord'
import { CACHE_KEY } from '../../lib/cache'
import {
  LEGACY_PERSISTED_STATE_KEY,
  PERSISTED_PARTITION_KEYS,
} from '../../stores/persistenceCoordinator'

const card: ScryfallCard = {
  id: 'card-1',
  name: 'Test Card',
  scryfall_uri: 'https://scryfall.com/card/test/card-1',
  type_line: 'Legendary Creature',
  color_identity: ['W'],
}
const partnerCard: ScryfallCard = {
  ...card,
  oracle_text: 'Partner',
  keywords: ['Partner'],
}

const options = {
  colorCount: 'any' as const,
  selectedColors: ['W'],
  limitByDecks: false,
  maxDecks: 1000,
  twoChoices: false,
  excludeGameChangers: false,
  excludeUniversesBeyond: false,
  useRankCutoff: false,
  colorCountMode: 'up-to' as const,
}

const validPullRecord = {
  id: 'record-1',
  createdAt: '2026-08-03T12:00:00.000Z',
  mode: 'commander',
  options,
  cards: [card],
}

const storageDescriptor = (
  operation: string,
  input: unknown,
  affectedTargets: string[]
) => ({
  kind: 'storage',
  operation,
  input,
  affectedTargets,
  baseline: affectedTargets.map((key) => ({ key, value: null })),
  knownPartialEffects: [],
})

describe('Recovery records', () => {
  it('round-trips an error and a draw descriptor with validated inputs', () => {
    const error = new NetworkError('timeout', 'Request timed out', {
      metadata: { url: 'https://api.scryfall.com' },
      operationId: 'operation-1',
      timestamp: 123,
    })
    const operation: RecoveryOperationDescriptor = {
      kind: 'draw',
      mode: 'commander',
      options,
    }

    const decoded = decodeRecoveryRecord(
      JSON.parse(serializeRecoveryRecord(error, operation))
    )

    expect(decoded?.error).toMatchObject({
      type: 'network',
      code: 'timeout',
      message: error.message,
      operationId: 'operation-1',
      timestamp: 123,
    })
    expect(decoded?.operation).toEqual(operation)
  })

  it('validates partner inputs and rejects malformed cards', () => {
    expect(
      decodeRecoveryOperation({
        kind: 'partner-primary',
        mode: 'partner',
        options,
        primary: partnerCard,
      })
    ).toMatchObject({ kind: 'partner-primary', primary: partnerCard })

    expect(
      decodeRecoveryOperation({
        kind: 'partner-primary',
        mode: 'partner',
        options,
        primary: { name: 'Missing required card fields' },
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        kind: 'commander-for-background',
        mode: 'partner',
        options,
        background: card,
      })
    ).toBeNull()
  })

  it('validates partner-choice and background operation inputs', () => {
    const choice = { id: 'choice-1', cards: [partnerCard] }
    expect(
      decodeRecoveryOperation({
        kind: 'partner-choice',
        mode: 'partner',
        options,
        choiceIndex: 0,
        choices: [choice],
      })
    ).toMatchObject({ kind: 'partner-choice', choices: [choice] })
    expect(
      decodeRecoveryOperation({
        kind: 'partner-choice',
        mode: 'partner',
        options,
        choiceIndex: 0,
        choices: [{ id: 'choice-1', cards: [card] }],
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        kind: 'commander-for-background',
        mode: 'partner',
        options,
        background: {
          ...card,
          type_line: 'Enchantment — Background',
        },
      })
    ).toMatchObject({ kind: 'commander-for-background' })
  })

  it('retains a valid error but rejects an invalid operation descriptor', () => {
    const error = new NetworkError('timeout', 'Request timed out')
    const record = JSON.parse(serializeRecoveryRecord(error, null))
    record.operation = {
      kind: 'draw',
      mode: 'unknown',
      options,
    }

    expect(decodeRecoveryRecord(record)).toMatchObject({
      error: { code: 'timeout' },
      operation: null,
    })
  })

  it('rejects storage descriptors with mismatched target baselines', () => {
    expect(
      decodeRecoveryOperation({
        kind: 'storage',
        operation: 'clear-saved',
        input: null,
        affectedTargets: ['randomander:state:v3:history'],
        baseline: [
          { key: 'randomander:state:v3:saved', value: null },
        ],
        knownPartialEffects: [],
      })
    ).toBeNull()
  })

  it('accepts known partial effects only for validated affected targets', () => {
    const descriptor = {
      kind: 'storage',
      operation: 'clear-network-cache',
      input: null,
      affectedTargets: [CACHE_KEY],
      baseline: [{ key: CACHE_KEY, value: null }],
      knownPartialEffects: [CACHE_KEY],
    }

    expect(decodeRecoveryOperation(descriptor)).toMatchObject({
      kind: 'storage',
      operation: 'clear-network-cache',
      knownPartialEffects: [CACHE_KEY],
    })
    expect(
      decodeRecoveryOperation({
        ...descriptor,
        knownPartialEffects: [PERSISTED_PARTITION_KEYS.saved],
      })
    ).toBeNull()
  })

  it('rejects malformed operation inputs and option values', () => {
    const invalidOptions = [
      null,
      { ...options, colorCount: 'invalid' },
      { ...options, selectedColors: 'W' },
      { ...options, selectedColors: ['X'] },
      { ...options, limitByDecks: 1 },
      { ...options, maxDecks: 1.5 },
      { ...options, twoChoices: 'true' },
      { ...options, excludeGameChangers: 1 },
      { ...options, useRankCutoff: null },
      { ...options, colorCountMode: 'invalid' },
    ]
    for (const invalid of invalidOptions) {
      expect(
        decodeRecoveryOperation({
          kind: 'draw',
          mode: 'commander',
          options: invalid,
        })
      ).toBeNull()
    }

    expect(decodeRecoveryOperation(null)).toBeNull()
    expect(decodeRecoveryOperation({ kind: 1 })).toBeNull()
    expect(decodeRecoveryOperation({ kind: 'unknown' })).toBeNull()
    expect(
      decodeRecoveryOperation({
        kind: 'draw',
        mode: 'unknown',
        options,
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        kind: 'partner-choice',
        mode: 'partner',
        options,
        choiceIndex: -1,
        choices: [{ id: 'choice-1', cards: [partnerCard] }],
      })
    ).toBeNull()
    for (const choices of [
      [],
      [
        { id: 'choice-1', cards: [partnerCard] },
        { id: 'choice-2', cards: [partnerCard] },
        { id: 'choice-3', cards: [partnerCard] },
      ],
      [{ id: 1, cards: [partnerCard] }],
      [{ id: 'choice-1', cards: [] }],
      [{ id: 'choice-1', cards: [{ id: 'invalid' }] }],
    ]) {
      expect(
        decodeRecoveryOperation({
          kind: 'partner-choice',
          mode: 'partner',
          options,
          choiceIndex: 0,
          choices,
        })
      ).toBeNull()
    }
  })

  it('validates storage operation inputs, targets, and recovery baselines', () => {
    const validCases = [
      storageDescriptor('add-history', { record: validPullRecord }, [
        CACHE_KEY,
        PERSISTED_PARTITION_KEYS.history,
      ]),
      storageDescriptor(
        'save-record',
        { record: validPullRecord, saveOptions: { replaceOldest: true } },
        [CACHE_KEY, PERSISTED_PARTITION_KEYS.saved]
      ),
      storageDescriptor('remove-saved', { id: 'saved-1' }, [
        CACHE_KEY,
        PERSISTED_PARTITION_KEYS.saved,
      ]),
      storageDescriptor('clear-history', null, [
        CACHE_KEY,
        PERSISTED_PARTITION_KEYS.history,
      ]),
      storageDescriptor('clear-saved', null, [
        CACHE_KEY,
        PERSISTED_PARTITION_KEYS.saved,
      ]),
      storageDescriptor('clear-network-cache', null, [CACHE_KEY]),
      storageDescriptor('clear-all-local-data', null, [
        CACHE_KEY,
        LEGACY_PERSISTED_STATE_KEY,
        ...Object.values(PERSISTED_PARTITION_KEYS),
      ]),
    ]
    for (const descriptor of validCases) {
      expect(decodeRecoveryOperation(descriptor)).not.toBeNull()
    }

    const addHistory = validCases[0]!
    const saveRecord = validCases[1]!
    const removeSaved = validCases[2]!
    const clearCache = validCases[5]!
    expect(
      decodeRecoveryOperation({ ...addHistory, input: null })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({ ...addHistory, input: {} })
    ).toBeNull()
    for (const record of [
      null,
      {},
      { ...validPullRecord, id: 1 },
      { ...validPullRecord, createdAt: 1 },
      { ...validPullRecord, mode: 'unknown' },
      { ...validPullRecord, options: null },
      { ...validPullRecord, cards: 'invalid' },
      { ...validPullRecord, cards: [{ id: 'invalid' }] },
    ]) {
      expect(
        decodeRecoveryOperation({
          ...addHistory,
          input: { record },
        })
      ).toBeNull()
    }
    expect(
      decodeRecoveryOperation({
        ...addHistory,
        input: {
          record: {
            ...validPullRecord,
            choices: [{ id: 'choice-1', cards: [partnerCard] }],
          },
        },
      })
    ).not.toBeNull()
    expect(
      decodeRecoveryOperation({
        ...addHistory,
        input: { record: { ...validPullRecord, choices: [] } },
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({ ...saveRecord, input: null })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        ...saveRecord,
        input: {
          record: validPullRecord,
          saveOptions: { replaceOldest: 'yes' },
        },
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        ...removeSaved,
        input: { id: 1 },
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        ...clearCache,
        input: {},
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        ...clearCache,
        operation: 'unknown',
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        ...clearCache,
        affectedTargets: [PERSISTED_PARTITION_KEYS.saved],
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        ...clearCache,
        affectedTargets: [CACHE_KEY, CACHE_KEY],
        baseline: [
          { key: CACHE_KEY, value: null },
          { key: CACHE_KEY, value: null },
        ],
      })
    ).toBeNull()
    expect(
      decodeRecoveryOperation({
        ...clearCache,
        knownPartialEffects: [CACHE_KEY, CACHE_KEY],
      })
    ).toBeNull()
  })

  it('validates persisted error shapes and supports each classified error type', () => {
    const errors = [
      new NetworkError('timeout', 'Network failed'),
      new ValidationError('schema-mismatch', 'Response was invalid'),
      new StorageError('write-failed', 'Storage failed'),
      new CacheError('corrupted', 'Cache was invalid'),
    ]
    for (const error of errors) {
      const decoded = decodeRecoveryRecord(
        JSON.parse(serializeRecoveryRecord(error, null))
      )
      expect(decoded?.error).toMatchObject({
        type: error.type,
        code: error.code,
      })
    }

    const validRecord = JSON.parse(
      serializeRecoveryRecord(new NetworkError('timeout', 'Network failed'), null)
    )
    const invalidRecords = [
      null,
      [],
      { ...validRecord, version: 2 },
      { ...validRecord, error: { ...validRecord.error, type: 'unknown' } },
      { ...validRecord, error: { ...validRecord.error, code: 'unknown' } },
      { ...validRecord, error: { ...validRecord.error, code: 'corrupted' } },
      { ...validRecord, error: { ...validRecord.error, message: 1 } },
      { ...validRecord, error: { ...validRecord.error, metadata: [] } },
      { ...validRecord, error: { ...validRecord.error, recoveryHints: ['unknown'] } },
      { ...validRecord, error: { ...validRecord.error, timestamp: Number.NaN } },
      ...['validation', 'storage', 'cache'].map((type) => ({
        ...validRecord,
        error: { ...validRecord.error, type, code: 'timeout' },
      })),
      {
        type: 'network',
        code: 'invalid',
        message: 'Legacy network failure',
        metadata: {},
        recoveryHints: [],
        timestamp: 1,
      },
    ]
    for (const invalid of invalidRecords) {
      expect(decodeRecoveryRecord(invalid)).toBeNull()
    }
    expect(
      decodeRecoveryRecord({
        type: 'network',
        code: 'timeout',
        message: 'Legacy network failure',
        metadata: {},
        recoveryHints: [],
        timestamp: 1,
      })
    ).toMatchObject({ error: { message: 'Legacy network failure' }, operation: null })
  })
})
