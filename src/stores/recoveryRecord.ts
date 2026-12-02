import {
  AppError,
  CacheError,
  NetworkError,
  StorageError,
  ValidationError,
  type ErrorCode,
  type ErrorType,
  type RecoveryHint,
} from '../lib/appError'
import {
  decodeScryfallCard,
  getPartnerKind,
  isBackgroundCard,
  type ScryfallCard,
} from '../lib/scryfall'
import { isRecord } from '../lib/runtimeValidation'
import type {
  CommanderChoice,
  Mode,
  OptionsState,
  PullRecord,
  SaveRecordOptions,
} from './randomander'
import {
  isValidStorageRecoveryBaseline,
  type StorageRecoveryTarget,
} from './storageRecovery'
import { CACHE_KEY } from '../lib/cache'
import {
  LEGACY_PERSISTED_STATE_KEY,
  PERSISTED_PARTITION_KEYS,
} from './persistenceCoordinator'

export const RECOVERY_RECORD_KEY = 'randomander:state:v3:error'
const RECOVERY_RECORD_SCHEMA = 'randomander-recovery'
const RECOVERY_RECORD_VERSION = 1 as const
const MODES = new Set<Mode>(['commander', 'partner', 'spark'])
const ERROR_TYPES = new Set<ErrorType>([
  'network',
  'validation',
  'storage',
  'cache',
])
const ERROR_CODES = new Set<ErrorCode>([
  'timeout',
  'http-error',
  'connection-failed',
  'malformed-data',
  'schema-mismatch',
  'quota-exceeded',
  'write-failed',
  'corrupted',
  'repair-failed',
])
const RECOVERY_HINTS = new Set<RecoveryHint>([
  'retry',
  'clear-cache',
  'clear-cache-retry',
  'export-then-clear',
  'reset-state',
])

type DrawInputs = Readonly<{
  mode: Mode
  options: OptionsState
}>

export type RecoveryOperationDescriptor =
  | (DrawInputs & Readonly<{ kind: 'draw' }>)
  | (DrawInputs &
      Readonly<{
        kind: 'partner-primary'
        primary: ScryfallCard
      }>)
  | (DrawInputs &
      Readonly<{
        kind: 'commander-for-background'
        background: ScryfallCard
      }>)
  | (DrawInputs &
      Readonly<{
        kind: 'partner-choice'
        choiceIndex: number
        choices: readonly CommanderChoice[]
      }>)
  | Readonly<{
      kind: 'storage'
      operation:
        | 'add-history'
        | 'save-record'
        | 'remove-saved'
        | 'clear-history'
        | 'clear-saved'
        | 'clear-network-cache'
        | 'clear-all-local-data'
      input:
        | Readonly<{ record: PullRecord }>
        | Readonly<{ record: PullRecord; saveOptions: SaveRecordOptions }>
        | Readonly<{ id: string }>
        | null
      affectedTargets: readonly string[]
      baseline: readonly StorageRecoveryTarget[]
      knownPartialEffects: readonly string[]
    }>

type StorageRecoveryOperationDescriptor = Extract<
  RecoveryOperationDescriptor,
  { kind: 'storage' }
>

export type DecodedRecoveryRecord = Readonly<{
  error: AppError
  operation: RecoveryOperationDescriptor | null
}>

const isMode = (value: unknown): value is Mode =>
  typeof value === 'string' && MODES.has(value as Mode)

const isOptions = (value: unknown): value is OptionsState => {
  if (!isRecord(value)) return false
  return (
    (value.colorCount === 'any' ||
      value.colorCount === '0' ||
      value.colorCount === '1' ||
      value.colorCount === '2' ||
      value.colorCount === '3' ||
      value.colorCount === '4' ||
      value.colorCount === '5') &&
    Array.isArray(value.selectedColors) &&
    value.selectedColors.every((color) =>
      ['W', 'U', 'B', 'R', 'G'].includes(String(color))
    ) &&
    typeof value.limitByDecks === 'boolean' &&
    Number.isSafeInteger(value.maxDecks) &&
    typeof value.twoChoices === 'boolean' &&
    typeof value.excludeUniversesBeyond === 'boolean' &&
    typeof value.excludeGameChangers === 'boolean' &&
    typeof value.useRankCutoff === 'boolean' &&
    (value.colorCountMode === 'up-to' ||
      value.colorCountMode === 'exactly')
  )
}

const decodeCard = (value: unknown): ScryfallCard | null => {
  try {
    return decodeScryfallCard(value, {
      source: 'persisted-state',
      path: 'operation.card',
    })
  } catch {
    return null
  }
}

const decodeChoices = (value: unknown): CommanderChoice[] | null => {
  if (!Array.isArray(value) || value.length === 0 || value.length > 2) {
    return null
  }
  const choices: CommanderChoice[] = []
  for (const candidate of value) {
    if (!isRecord(candidate) || typeof candidate.id !== 'string') return null
    if (!Array.isArray(candidate.cards) || candidate.cards.length === 0) {
      return null
    }
    const cards = candidate.cards.map(decodeCard)
    if (cards.some((card) => card === null)) return null
    choices.push({ id: candidate.id, cards: cards as ScryfallCard[] })
  }
  return choices
}

// Normalize only an absent optional field; malformed supplied values still fail validation.
const normalizeLegacyOptions = (value: unknown): unknown =>
  isRecord(value) && isRecord(value.options)
    ? {
        ...value,
        options: {
          ...value.options,
          excludeUniversesBeyond: value.options.excludeUniversesBeyond === undefined
            ? false
            : value.options.excludeUniversesBeyond,
        },
      }
    : value

const decodePullRecord = (value: unknown): PullRecord | null => {
  value = normalizeLegacyOptions(value)
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.createdAt !== 'string' ||
    !isMode(value.mode) ||
    !isOptions(value.options) ||
    !Array.isArray(value.cards)
  ) {
    return null
  }
  const cards = value.cards.map(decodeCard)
  if (cards.some((card) => card === null)) return null
  const choices =
    value.choices === undefined ? undefined : decodeChoices(value.choices)
  if (value.choices !== undefined && !choices) return null
  return {
    id: value.id,
    createdAt: value.createdAt,
    mode: value.mode,
    options: value.options,
    cards: cards as ScryfallCard[],
    ...(choices ? { choices } : {}),
  }
}

const storageTargetsFor = (
  operation: StorageRecoveryOperationDescriptor['operation']
): string[] => {
  switch (operation) {
    case 'add-history':
    case 'clear-history':
      return [CACHE_KEY, PERSISTED_PARTITION_KEYS.history]
    case 'save-record':
    case 'remove-saved':
    case 'clear-saved':
      return [CACHE_KEY, PERSISTED_PARTITION_KEYS.saved]
    case 'clear-network-cache':
      return [CACHE_KEY]
    case 'clear-all-local-data':
      return [
        CACHE_KEY,
        LEGACY_PERSISTED_STATE_KEY,
        ...Object.values(PERSISTED_PARTITION_KEYS),
      ]
  }
}

export const decodeRecoveryOperation = (
  value: unknown
): RecoveryOperationDescriptor | null => {
  value = normalizeLegacyOptions(value)
  if (!isRecord(value) || typeof value.kind !== 'string') return null
  if (
    value.kind === 'draw' ||
    value.kind === 'partner-primary' ||
    value.kind === 'commander-for-background'
  ) {
    if (!isMode(value.mode) || !isOptions(value.options)) return null
    if (value.kind === 'draw') {
      return { kind: 'draw', mode: value.mode, options: value.options }
    }
    if (value.kind === 'partner-primary') {
      const primary = decodeCard(value.primary)
      return primary && getPartnerKind(primary)
        ? {
          kind: 'partner-primary',
          mode: value.mode,
          options: value.options,
          primary,
        }
        : null
    }
    const background = decodeCard(value.background)
    return background && isBackgroundCard(background)
      ? {
          kind: 'commander-for-background',
          mode: value.mode,
          options: value.options,
          background,
        }
      : null
  }
  if (value.kind === 'partner-choice') {
    if (
      !isMode(value.mode) ||
      !isOptions(value.options) ||
      !Number.isSafeInteger(value.choiceIndex) ||
      (value.choiceIndex as number) < 0
    ) {
      return null
    }
    const choices = decodeChoices(value.choices)
    const primary = choices?.[value.choiceIndex as number]?.cards[0]
    return (
      choices &&
      primary &&
      (isBackgroundCard(primary) || getPartnerKind(primary) !== null)
    )
      ? {
          kind: 'partner-choice',
          mode: value.mode,
          options: value.options,
          choiceIndex: value.choiceIndex as number,
          choices,
        }
      : null
  }
  if (value.kind !== 'storage') return null
  const operations = new Set([
    'add-history',
    'save-record',
    'remove-saved',
    'clear-history',
    'clear-saved',
    'clear-network-cache',
    'clear-all-local-data',
  ])
  const affectedTargets = value.affectedTargets
  const baseline = value.baseline
  if (
    typeof value.operation !== 'string' ||
    !operations.has(value.operation) ||
    !Array.isArray(affectedTargets) ||
    !affectedTargets.every((key) => typeof key === 'string') ||
    !isValidStorageRecoveryBaseline(baseline) ||
    affectedTargets.length !== baseline.length ||
    baseline.some(
      (target) => !affectedTargets.includes(target.key)
    ) ||
    !Array.isArray(value.knownPartialEffects) ||
    !value.knownPartialEffects.every(
      (effect) =>
        typeof effect === 'string' &&
        affectedTargets.includes(effect)
    ) ||
    new Set(value.knownPartialEffects).size !== value.knownPartialEffects.length
  ) {
    return null
  }

  const expectedTargets = storageTargetsFor(
    value.operation as StorageRecoveryOperationDescriptor['operation']
  )
  if (
    affectedTargets.length !== expectedTargets.length ||
    expectedTargets.some((key) => !affectedTargets.includes(key))
  ) {
    return null
  }

  let input: StorageRecoveryOperationDescriptor
  if (value.operation === 'add-history') {
    if (!isRecord(value.input)) return null
    const record = decodePullRecord(value.input.record)
    if (!record) return null
    input = {
      kind: 'storage',
      operation: 'add-history',
      input: { record },
      affectedTargets,
      baseline,
      knownPartialEffects: value.knownPartialEffects,
    }
  } else if (value.operation === 'save-record') {
    if (!isRecord(value.input)) return null
    const record = decodePullRecord(value.input.record)
    const saveOptions = value.input.saveOptions
    if (
      !record ||
      !isRecord(saveOptions) ||
      (saveOptions.replaceOldest !== undefined &&
        typeof saveOptions.replaceOldest !== 'boolean')
    ) {
      return null
    }
    input = {
      kind: 'storage',
      operation: 'save-record',
      input: {
        record,
        saveOptions: {
          ...(saveOptions.replaceOldest === undefined
            ? {}
            : { replaceOldest: saveOptions.replaceOldest }),
        },
      },
      affectedTargets,
      baseline,
      knownPartialEffects: value.knownPartialEffects,
    }
  } else if (value.operation === 'remove-saved') {
    if (!isRecord(value.input) || typeof value.input.id !== 'string') return null
    input = {
      kind: 'storage',
      operation: 'remove-saved',
      input: { id: value.input.id },
      affectedTargets,
      baseline,
      knownPartialEffects: value.knownPartialEffects,
    }
  } else {
    if (value.input !== null) return null
    input = {
      kind: 'storage',
      operation: value.operation as StorageRecoveryOperationDescriptor['operation'],
      input: null,
      affectedTargets,
      baseline,
      knownPartialEffects: value.knownPartialEffects,
    }
  }
  return input
}

const decodeError = (value: unknown): AppError | null => {
  if (
    !isRecord(value) ||
    typeof value.type !== 'string' ||
    !ERROR_TYPES.has(value.type as ErrorType) ||
    typeof value.code !== 'string' ||
    !ERROR_CODES.has(value.code as ErrorCode) ||
    typeof value.message !== 'string' ||
    !isRecord(value.metadata) ||
    !Array.isArray(value.recoveryHints) ||
    !value.recoveryHints.every(
      (hint) => typeof hint === 'string' && RECOVERY_HINTS.has(hint as RecoveryHint)
    ) ||
    typeof value.timestamp !== 'number' ||
    !Number.isFinite(value.timestamp)
  ) {
    return null
  }

  const options = {
    metadata: value.metadata,
    recoveryHints: value.recoveryHints as RecoveryHint[],
    sourceId: typeof value.sourceId === 'string' ? value.sourceId : undefined,
    operationId:
      typeof value.operationId === 'string' ? value.operationId : undefined,
    requestId:
      typeof value.requestId === 'string' ? value.requestId : undefined,
    timestamp: value.timestamp,
  }
  let error: AppError
  if (value.type === 'network') {
    if (
      value.code !== 'timeout' &&
      value.code !== 'http-error' &&
      value.code !== 'connection-failed'
    ) return null
    error = new NetworkError(value.code, value.message, options)
  } else if (value.type === 'validation') {
    if (value.code !== 'malformed-data' && value.code !== 'schema-mismatch') {
      return null
    }
    error = new ValidationError(value.code, value.message, options)
  } else if (value.type === 'storage') {
    if (value.code !== 'quota-exceeded' && value.code !== 'write-failed') {
      return null
    }
    error = new StorageError(value.code, value.message, options)
  } else {
    if (value.code !== 'corrupted' && value.code !== 'repair-failed') {
      return null
    }
    error = new CacheError(value.code, value.message, options)
  }
  if (typeof value.stack === 'string') error.stack = value.stack
  return error
}

export const serializeRecoveryRecord = (
  error: AppError,
  operation: RecoveryOperationDescriptor | null
) =>
  JSON.stringify({
    schema: RECOVERY_RECORD_SCHEMA,
    version: RECOVERY_RECORD_VERSION,
    error,
    operation,
  })

export const decodeRecoveryRecord = (
  value: unknown
): DecodedRecoveryRecord | null => {
  if (!isRecord(value)) return null
  if (value.schema !== RECOVERY_RECORD_SCHEMA) {
    const legacyError = decodeError(value)
    return legacyError ? { error: legacyError, operation: null } : null
  }
  if (value.version !== RECOVERY_RECORD_VERSION) return null
  const error = decodeError(value.error)
  if (!error) return null
  return {
    error,
    operation: decodeRecoveryOperation(value.operation),
  }
}
