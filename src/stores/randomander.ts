import { defineStore } from 'pinia'
import { computed, nextTick, reactive, ref, shallowRef, watch } from 'vue'
import {
  formatColorIdentity,
  getCardSlug,
  getPartnerKind,
  getPartnerVariant,
  getPartnerWithName,
  getTypeLine,
  isBackgroundCard,
  isLegalPartnerPair,
  type PartnerKind,
  type PriceProvider,
  type ScryfallCard,
} from '../lib/scryfall'
import {
  fetchCardByExactName,
  fetchRandomCard,
  fetchRankedRandomCard,
  isScryfallRequestError,
} from '../services/scryfall'
import type { EdhrecTag, EdhrecMeta } from '../services/edhrec'
import {
  type StorageFailureKind,
} from '../lib/storage'
import { recordDrawMetric } from '../lib/operationalMetrics'
import { mapDrawOutcome } from '../lib/drawOutcomeMetrics'
import {
  CACHE_KEY,
  clearCache,
  clearCacheWhileLocked,
  removeCacheWhileLocked,
} from '../lib/cache'
import {
  compileColorFilter,
  formatColorCountLabel,
  type CompiledColorFilter,
} from '../lib/colorFilter'
import { RuntimeDataError } from '../lib/runtimeValidation'
import {
  HttpError,
  RequestTimeoutError,
  type CacheOptions,
} from '../services/http'
import {
  AppError,
  StorageError,
} from '../lib/appError'
import { getGlobalErrorLogger } from '../lib/errorLogger'
import {
  createDrawWorkflowContext,
  DRAW_WORKFLOW_DEADLINE_MS,
  DrawWorkflowNoMatchError,
  DrawWorkflowTimeoutError,
  type DrawWorkflowContext,
  type DrawWorkflowStopReason,
} from './drawWorkflow'
import {
  DEFAULT_CACHE,
  DEFAULT_DISPLAY,
  DEFAULT_OPTIONS,
  DEFAULT_PERFORMANCE,
  PERSISTED_COLLECTION_LIMIT,
  PERSISTED_STATE_VERSION,
  type PersistedStateV2,
} from './randomanderPersistence'
import {
  PERSISTED_PARTITIONS,
  PERSISTED_PARTITION_KEYS,
  LEGACY_PERSISTED_STATE_KEY,
  createPersistenceCoordinator,
  createPersistenceWriterId,
  loadPersistedState,
  type PersistedPartition,
  type PersistedPartitionValues,
  type PersistenceFlushResult,
} from './persistenceCoordinator'
import { withStorageLock } from '../lib/storageCoordination'
import {
  getPullRecordFingerprint,
  getResultFingerprint,
  getResultGroups,
  prependHistoryRecord,
  snapshotPullRecord,
} from './randomanderRecords'
import {
  getMetadataFailureMessage,
  getMetadataKey,
  getMetadataTargets,
  usesCommanderMetadataLink,
} from './randomanderMetadata'
import {
  getPartnerActionLabel,
  requireLegalPartnerPair,
} from './randomanderPairing'
import {
  RECOVERY_RECORD_KEY,
  decodeRecoveryOperation,
  decodeRecoveryRecord,
  serializeRecoveryRecord,
  type RecoveryOperationDescriptor,
} from './recoveryRecord'
import {
  clearRecoveryRecordFromBothBackends,
  readRecoveryRecord,
  writeRecoveryRecord,
} from './recoveryPersistence'
import {
  captureStorageRecoveryBaseline,
  replayStorageRecovery,
  type StorageRecoveryTarget,
} from './storageRecovery'

export {
  DRAW_WORKFLOW_CALL_BUDGET,
  DRAW_WORKFLOW_DEADLINE_MS,
} from './drawWorkflow'

export type Mode = 'commander' | 'spark' | 'partner'
export type ViewKey = 'draw'
export type LegacyViewKey = ViewKey | 'settings' | 'history' | 'saved'
export type ActivePanelKey = 'filters' | 'history' | 'saved' | 'settings'
export type ThemeMode = 'light' | 'dark' | 'system'

// Automatic deck-count filtering and post-draw badges remain test-only.
// User-requested theme generation uses its separate production adapter.
export const AUTOMATED_EDHREC_METADATA_ENABLED = import.meta.env.MODE === 'test'

export type MetadataLoadStatus =
  | 'idle'
  | 'loading'
  | 'success-data'
  | 'success-empty'
  | 'error'

export type MetadataLoadState = Readonly<{
  status: MetadataLoadStatus
  error: string
}>

export type CommanderChoice = {
  id: string
  cards: ScryfallCard[]
}

export type ColorCount = 'any' | '0' | '1' | '2' | '3' | '4' | '5'

export type OptionsState = {
  colorCount: ColorCount
  selectedColors: string[]
  limitByDecks: boolean
  maxDecks: number
  twoChoices: boolean
  excludeUniversesBeyond: boolean
  excludeGameChangers: boolean
  useRankCutoff: boolean
  colorCountMode: 'up-to' | 'exactly'
}

export type DisplaySettings = {
  showHeader: boolean
  showStatus: boolean
  showChips: boolean
  showCardTitles: boolean
  showColorIdentity: boolean
  showLinks: boolean
  showTags: boolean
  usePairTags: boolean
  showAmbient: boolean
  enablePrestigeReveal: boolean
  priceProvider: PriceProvider
}

export type CacheSettings = {
  enabled: boolean
  ttlHours: number
  maxEntries: number
}

export type PerformanceSettings = {
  reduceMotion: boolean
  simplifyBackdrop: boolean
  reduceTransparency: boolean
}

export type PullRecord = {
  id: string
  createdAt: string
  mode: Mode
  options: OptionsState
  cards: ScryfallCard[]
  choices?: CommanderChoice[]
}

export type SaveRecordOptions = Readonly<{
  replaceOldest?: boolean
}>

export const MAX_HISTORY = PERSISTED_COLLECTION_LIMIT
export const MAX_SAVED = PERSISTED_COLLECTION_LIMIT

type RequestOptions = Readonly<
  Omit<OptionsState, 'selectedColors'> & {
    selectedColors: readonly string[]
  }
>

type ResultProvenance = Readonly<{
  mode: Mode
  options: RequestOptions
}>

type DrawRequestConfig = ResultProvenance &
  Readonly<{
    signature: string
    drawCount: number
    isChoiceMode: boolean
    colorFilter: CompiledColorFilter
    pairColorFilter: CompiledColorFilter
    cacheOptions?: Readonly<CacheOptions>
    queries: Readonly<{
      background: string
      chooseBackgroundCommander: string
      commander: string
      doctors: string
      friendsForever: string
      genericPartner: string
      partnerPool: string
      spark: string
    }>
  }>

type ActiveDrawWorkflow = DrawWorkflowContext<DrawRequestConfig>

class CandidateMismatchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CandidateMismatchError'
  }
}

export const modes = [
  {
    id: 'commander',
    label: 'Commander',
    description: 'One legal commander.',
  },
  {
    id: 'partner',
    label: 'Partner pair',
    description: 'A legal partner pair.',
  },
  {
    id: 'spark',
    label: '3-card spark',
    description: 'Three Commander-legal cards.',
  },
] as const

export const viewNavItems: Array<{ id: ViewKey; label: string }> = [
  { id: 'draw', label: 'Draw' },
] as const

export const colorOptions = [
  { value: 'any', label: 'Any colors' },
  { value: '0', label: 'Colorless' },
  { value: '1', label: 'Mono-color' },
  { value: '2', label: 'Two colors' },
  { value: '3', label: 'Three colors' },
  { value: '4', label: 'Four colors' },
  { value: '5', label: 'Five colors' },
] as const

export const COLOR_CHOICES = [
  {
    symbol: 'C',
    name: 'Colorless',
  },
  {
    symbol: 'W',
    name: 'White',
  },
  {
    symbol: 'U',
    name: 'Blue',
  },
  {
    symbol: 'B',
    name: 'Black',
  },
  {
    symbol: 'R',
    name: 'Red',
  },
  {
    symbol: 'G',
    name: 'Green',
  },
] as const

const defaultOptions: OptionsState = {
  ...DEFAULT_OPTIONS,
  selectedColors: [],
}

const createId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`

const persistenceFailureMessage = (kind: StorageFailureKind) => {
  if (kind === 'quota') {
    return 'Browser storage is full, so these changes are only available in this tab.'
  }
  if (kind === 'security' || kind === 'unavailable') {
    return 'Browser storage is blocked, so these changes are only available in this tab.'
  }
  if (kind === 'invalid-data') {
    return 'Saved browser data could not be read. Defaults are in use until storage is repaired.'
  }
  return 'Randomander could not save these changes to browser storage.'
}

export const useRandomanderStore = defineStore('randomander', () => {
  const loadedPersistence = loadPersistedState()
  let recoveryLoadError: unknown = null
  let invalidRecoveryRecord = false
  let loadedRecovery: ReturnType<typeof decodeRecoveryRecord> = null
  let rawRecovery: string | null = null
  try {
    rawRecovery = localStorage.getItem(RECOVERY_RECORD_KEY)
    if (rawRecovery !== null) {
      try {
        loadedRecovery = decodeRecoveryRecord(JSON.parse(rawRecovery))
        invalidRecoveryRecord = loadedRecovery === null
      } catch {
        invalidRecoveryRecord = true
      }
    }
  } catch (error) {
    recoveryLoadError = error
  }
  const persisted = loadedPersistence.state
  const persistedView = persisted.view
  const initialPanel =
    persistedView === 'history' || persistedView === 'saved' ? persistedView : null

  const view = ref<ViewKey>('draw')
  const activePanel = ref<ActivePanelKey | null>(initialPanel)
  const mode = ref<Mode>(persisted.mode)
  const options = reactive<OptionsState>({
    ...persisted.options,
    limitByDecks: AUTOMATED_EDHREC_METADATA_ENABLED
      ? persisted.options.limitByDecks
      : false,
    selectedColors: [...persisted.options.selectedColors],
  })
  const display = reactive<DisplaySettings>({
    ...persisted.display,
    showTags: AUTOMATED_EDHREC_METADATA_ENABLED
      ? persisted.display.showTags
      : false,
  })
  const cacheSettings = reactive<CacheSettings>({ ...persisted.cache })
  const performance = reactive<PerformanceSettings>({ ...persisted.performance })
  const theme = ref<ThemeMode>(persisted.theme)
  const history = ref<PullRecord[]>(persisted.history)
  const saved = ref<PullRecord[]>(persisted.saved)

  const cards = ref<ScryfallCard[]>([])
  const choices = ref<CommanderChoice[]>([])
  const sparkPalette = ref<string[] | null>(null)
  const isLoading = ref(false)
  const errorMessage = ref('')
  const showingCachedData = ref(false)
  const lastError = ref<AppError | null>(loadedRecovery?.error ?? null)
  const lastRecoveryOperation = shallowRef<RecoveryOperationDescriptor | null>(
    loadedRecovery?.operation ?? null
  )
  const errorHistory = ref<AppError[]>([])
  const initialPersistenceFailure: StorageFailureKind | null =
    loadedPersistence.failures[0] ?? null
  const persistenceError = ref(
    initialPersistenceFailure
      ? persistenceFailureMessage(initialPersistenceFailure)
      : ''
  )
  const persistenceNotice = ref(
    recoveryLoadError
      ? 'Saved recovery state could not be read and may not be available.'
      : invalidRecoveryRecord
        ? 'Saved recovery data is invalid and cannot be safely retried.'
        : loadedRecovery?.error && !loadedRecovery.operation
          ? 'The saved error was restored, but its operation could not be safely retried.'
          : ''
  )
  const recoveryReady = ref(rawRecovery !== null)
  const metadataSurfaceVisible = ref(false)
  const resultProvenance = shallowRef<ResultProvenance | null>(null)

  let activeWorkflow: ActiveDrawWorkflow | null = null
  let recoveryPersistenceMutationId = 0
  if (rawRecovery === null) {
    const mutationId = recoveryPersistenceMutationId
    void readRecoveryRecord().then((result) => {
      recoveryReady.value = true
      if (mutationId !== recoveryPersistenceMutationId) return
      if (!result.ok) {
        recoveryLoadError = result.error
        persistenceNotice.value =
          'Saved recovery state could not be read and may not be available.'
        getGlobalErrorLogger().logError(
          new StorageError(
            'write-failed',
            'The saved recovery state could not be read.',
            {
              sourceId: RECOVERY_RECORD_KEY,
              originalError: result.error,
            }
          ),
          'error-recovery'
        )
        return
      }

      recoveryLoadError = null
      if (result.value !== null) {
        try {
          loadedRecovery = decodeRecoveryRecord(JSON.parse(result.value))
          invalidRecoveryRecord = loadedRecovery === null
        } catch {
          loadedRecovery = null
          invalidRecoveryRecord = true
        }
      }
      lastError.value = loadedRecovery?.error ?? null
      lastRecoveryOperation.value = loadedRecovery?.operation ?? null
      persistenceNotice.value = invalidRecoveryRecord
        ? 'Saved recovery data is invalid and cannot be safely retried.'
        : loadedRecovery?.error && !loadedRecovery.operation
          ? 'The saved error was restored, but its operation could not be safely retried.'
          : ''
    })
  }

  const workflowsUsingStaleCache = new WeakSet<ActiveDrawWorkflow>()
  let suppressQueryInvalidation = false
  let suppressPersistenceWatch = false
  let persistenceCoordinator: ReturnType<
    typeof createPersistenceCoordinator
  > | null = null
  let storageRecoveryReplayLockHeld = false
  const workflowMetricStartedAt = new Map<string, number>()
  const workflowMetricErrors = new Map<string, unknown>()
  const tagController = ref<AbortController | null>(null)
  const tagLookup = ref<Record<string, EdhrecTag[]>>({})
  const metadataStateLookup = ref<Record<string, MetadataLoadState>>({})
  const tagRequestId = ref(0)
  const metaCache = reactive(new Map<string, EdhrecMeta>())
  let pendingDurabilityAction: (() => boolean | Promise<boolean>) | null = null
  const isOptionsOpen = computed(() => activePanel.value === 'filters')

  const cacheOptions = computed<CacheOptions | undefined>(() => {
    if (!cacheSettings.enabled) return undefined
    return {
      enabled: true,
      ttlMs: cacheSettings.ttlHours * 60 * 60 * 1000,
      maxEntries: cacheSettings.maxEntries,
    }
  })

  const drawCount = computed(() => {
    if (mode.value === 'spark') return 3
    if (mode.value === 'partner') return 2
    return 1
  })

  const primaryCard = computed(() => cards.value[0] ?? null)
  const primaryPartnerKind = computed<PartnerKind>(() =>
    primaryCard.value ? getPartnerKind(primaryCard.value) : null
  )
  const canRandomizePartner = computed(
    () =>
      mode.value === 'commander' &&
      (isBackgroundCard(primaryCard.value) || primaryPartnerKind.value !== null)
  )

  const isChoiceMode = computed(
    () => options.twoChoices && mode.value !== 'spark'
  )
  const hasResults = computed(() =>
    isChoiceMode.value ? choices.value.length > 0 : cards.value.length > 0
  )

  const compiledColorFilter = computed(() =>
    compileColorFilter({
      mode: mode.value,
      colorCount: options.colorCount,
      colorCountMode: options.colorCountMode,
      selectedColors: options.selectedColors,
    })
  )
  const colorCountNumber = computed(() => compiledColorFilter.value.count)
  const selectedColorSet = computed(
    () => new Set(compiledColorFilter.value.selectedColors)
  )
  const allowedColors = computed(() => [
    ...compiledColorFilter.value.allowedColors,
  ])
  const colorFilterLabel = computed(
    () => compiledColorFilter.value.ui.summary
  )
  const colorFilterProblem = computed(
    () => compiledColorFilter.value.problem?.message ?? ''
  )
  const colorComparisonDescription = computed(
    () => compiledColorFilter.value.ui.comparisonDescription
  )

  const sparkPaletteLabel = computed(() =>
    sparkPalette.value ? formatColorIdentity(sparkPalette.value) : ''
  )

  const modeLabel = computed(
    () => modes.find((modeOption) => modeOption.id === mode.value)?.label ?? 'Commander'
  )

  const stageTitle = computed(() => {
    if (!hasResults.value && !errorMessage.value && !isLoading.value) {
      return 'Commander studio'
    }
    if (isChoiceMode.value) return 'Choose your lead'
    if (mode.value === 'spark') return 'Deckbuilding sparks'
    if (mode.value === 'partner') return 'Partner pairing'
    return 'Commander draw'
  })

  const summaryChips = computed(() => {
    const chips: string[] = []
    chips.push(`Mode: ${modeLabel.value}`)
    if (
      mode.value !== 'spark' ||
      options.colorCount !== 'any' ||
      options.selectedColors.length > 0
    ) {
      chips.push(`Colors: ${colorFilterLabel.value}`)
    }
    if (mode.value !== 'spark' && options.excludeUniversesBeyond) {
      chips.push('No Universes Beyond')
    }
    if (mode.value === 'spark' && options.excludeGameChangers) {
      chips.push('No Game Changers')
    }
    if (sparkPalette.value) {
      chips.push(`Palette: ${sparkPaletteLabel.value}`)
    }
    if (options.limitByDecks && !options.useRankCutoff) {
      chips.push(`Decks < ${options.maxDecks}`)
    }
    if (options.useRankCutoff) {
      chips.push('Skip top 10%')
    }
    if (options.twoChoices && mode.value !== 'spark') {
      chips.push('Two options')
    }
    return chips
  })

  const colorLabel = computed(() => compiledColorFilter.value.ui.fieldLabel)

  const choiceLabel = computed(() =>
    mode.value === 'partner'
      ? 'Show two partner options'
      : 'Show two commander options'
  )

  const statusText = computed(() => {
    if (isLoading.value) return 'Fetching a random pull from Scryfall...'
    if (errorMessage.value) return 'Something went wrong.'
    if (!hasResults.value) return 'Ready to randomize.'
    if (isChoiceMode.value) {
      return mode.value === 'partner'
        ? 'Showing two partner-ready options.'
        : 'Showing two commander options.'
    }
    if (mode.value === 'spark') {
      const extras: string[] = []
      if (options.excludeGameChangers) extras.push('Game Changers excluded')
      if (sparkPalette.value) extras.push(`Palette: ${sparkPaletteLabel.value}`)
      return `Showing ${cards.value.length} cards${
        extras.length ? `. ${extras.join('. ')}.` : '.'
      }`
    }
    if (mode.value === 'partner') {
      return 'Showing a compatible partner pair.'
    }
    if (mode.value === 'commander' && cards.value.length > 1) {
      return 'Showing a commander and a compatible partner.'
    }
    return `Showing ${cards.value.length} random card${
      cards.value.length > 1 ? 's' : ''
    }.`
  })

  const isFirstLoad = computed(
    () => !hasResults.value && !errorMessage.value && !isLoading.value
  )

  const getPartnerButtonLabel = getPartnerActionLabel

  const partnerButtonLabel = computed(() =>
    getPartnerButtonLabel(primaryCard.value)
  )

  const gameChangerFilter = computed(() =>
    mode.value === 'spark' && options.excludeGameChangers
      ? ' -is:game-changer'
      : ''
  )

  const joinQuery = (...parts: Array<string | null | undefined>) =>
    parts.filter(Boolean).join(' ').trim()

  const colorIdentityQuery = computed(() =>
    compiledColorFilter.value.getScryfallClause()
  )

  // Keep the stored preference in Spark, but never constrain its card pool.
  const universesBeyondClause = (
    requestMode: Mode,
    requestOptions: Pick<RequestOptions, 'excludeUniversesBeyond'>
  ) =>
    requestMode !== 'spark' && requestOptions.excludeUniversesBeyond
      ? '-is:universesbeyond'
      : ''
  const eligibilityClause = computed(() => universesBeyondClause(mode.value, options))

  const commanderQuery = computed(() =>
    joinQuery('is:commander legal:commander', colorIdentityQuery.value, eligibilityClause.value)
  )
  const sparkQuery = computed(() =>
    joinQuery('legal:commander', gameChangerFilter.value, colorIdentityQuery.value)
  )
  const partnerPoolQuery = computed(() =>
    joinQuery(
      'is:commander legal:commander (keyword:partner or keyword:"partner with" or keyword:"friends forever" or keyword:"choose a background" or keyword:"doctor\'s companion")',
      colorIdentityQuery.value,
      eligibilityClause.value
    )
  )
  const genericPartnerQuery = computed(() =>
    joinQuery('is:commander legal:commander keyword:partner', colorIdentityQuery.value, eligibilityClause.value)
  )
  const friendsForeverQuery = computed(() =>
    joinQuery('is:commander legal:commander keyword:"friends forever"', colorIdentityQuery.value, eligibilityClause.value)
  )
  const doctorsQuery = computed(() =>
    joinQuery(
      'is:commander legal:commander type:"Time Lord" type:doctor',
      colorIdentityQuery.value,
      eligibilityClause.value
    )
  )
  const backgroundQuery = computed(() =>
    joinQuery('type:background legal:commander', colorIdentityQuery.value, eligibilityClause.value)
  )
  const snapshotOptions = (): RequestOptions =>
    Object.freeze({
      ...options,
      limitByDecks: AUTOMATED_EDHREC_METADATA_ENABLED
        ? options.limitByDecks
        : false,
      selectedColors: Object.freeze([...options.selectedColors]),
    })

  const cloneRequestOptions = (requestOptions: RequestOptions): OptionsState => ({
    ...requestOptions,
    selectedColors: [...requestOptions.selectedColors],
  })

  const getRequestSignature = (
    requestMode: Mode,
    requestOptions: RequestOptions
  ) =>
    JSON.stringify([
      requestMode,
      requestOptions.colorCount,
      requestOptions.colorCountMode,
      universesBeyondClause(requestMode, requestOptions),
      requestOptions.excludeGameChangers,
      requestOptions.selectedColors,
      requestOptions.limitByDecks,
      requestOptions.maxDecks,
      requestOptions.twoChoices,
      requestOptions.useRankCutoff,
    ])

  const getCurrentRequestSignature = () =>
    getRequestSignature(mode.value, snapshotOptions())

  const applyRecoveryInputs = (operation: {
    mode: Mode
    options: OptionsState
  }) => {
    suppressQueryInvalidation = true
    try {
      mode.value = operation.mode
      Object.assign(options, {
        ...operation.options,
        selectedColors: [...operation.options.selectedColors],
      })
    } finally {
      suppressQueryInvalidation = false
    }
  }

  const captureRequestConfig = (): DrawRequestConfig => {
    const requestMode = mode.value
    const requestOptions = snapshotOptions()
    const colorFilter = compileColorFilter({
      mode: requestMode,
      colorCount: requestOptions.colorCount,
      colorCountMode: requestOptions.colorCountMode,
      selectedColors: requestOptions.selectedColors,
    })
    const pairColorFilter = compileColorFilter({
      mode: 'partner',
      colorCount: requestOptions.colorCount,
      colorCountMode: requestOptions.colorCountMode,
      selectedColors: requestOptions.selectedColors,
    })
    const eligibleQuery = (query: string) =>
      joinQuery(query, universesBeyondClause(requestMode, requestOptions))
    const requestCacheOptions = cacheOptions.value
      ? Object.freeze({ ...cacheOptions.value })
      : undefined
    return Object.freeze({
      mode: requestMode,
      options: requestOptions,
      signature: getRequestSignature(requestMode, requestOptions),
      drawCount: requestMode === 'spark' ? 3 : requestMode === 'partner' ? 2 : 1,
      isChoiceMode: requestOptions.twoChoices && requestMode !== 'spark',
      colorFilter,
      pairColorFilter,
      cacheOptions: requestCacheOptions,
      queries: Object.freeze({
        background: eligibleQuery('type:background legal:commander'),
        chooseBackgroundCommander:
          eligibleQuery('is:commander legal:commander o:"choose a background"'),
        commander: eligibleQuery('is:commander legal:commander'),
        doctors: eligibleQuery('is:commander legal:commander type:"Time Lord" type:doctor'),
        friendsForever:
          eligibleQuery('is:commander legal:commander keyword:"friends forever"'),
        genericPartner: eligibleQuery('is:commander legal:commander keyword:partner'),
        partnerPool:
          eligibleQuery('is:commander legal:commander (keyword:partner or keyword:"partner with" or keyword:"friends forever" or keyword:"choose a background" or keyword:"doctor\'s companion")'),
        spark: joinQuery(
          'legal:commander',
          requestOptions.excludeGameChangers ? '-is:game-changer' : ''
        ),
      }),
    })
  }

  const provenanceFromConfig = (
    config: DrawRequestConfig
  ): ResultProvenance =>
    Object.freeze({ mode: config.mode, options: config.options })

  const usesCommanderLink = (card: ScryfallCard) =>
    usesCommanderMetadataLink(mode.value, card)

  const shouldShowTags = (card: ScryfallCard) =>
    AUTOMATED_EDHREC_METADATA_ENABLED &&
    display.showTags &&
    usesCommanderLink(card)

  const getGroupsForState = (
    cardsToCheck: ScryfallCard[],
    choiceRecords?: CommanderChoice[]
  ) => getResultGroups(cardsToCheck, choiceRecords) as ScryfallCard[][]

  const getFingerprintForGroups = (
    modeToFingerprint: Mode,
    cardsToFingerprint: ScryfallCard[],
    choiceRecords?: CommanderChoice[]
  ) => getResultFingerprint(
    modeToFingerprint,
    cardsToFingerprint,
    choiceRecords
  )

  const getRecordFingerprint = getPullRecordFingerprint

  const savedFingerprints = computed(
    () =>
      new Set(
        saved.value
          .map((record) => getRecordFingerprint(record))
          .filter((fingerprint): fingerprint is string => fingerprint !== null)
      )
  )

  const currentResultFingerprint = computed(() =>
    getFingerprintForGroups(
      resultProvenance.value?.mode ?? mode.value,
      cards.value,
      choices.value
    )
  )

  const isCurrentSaved = computed(() => {
    const fingerprint = currentResultFingerprint.value
    return fingerprint ? savedFingerprints.value.has(fingerprint) : false
  })

  const isRecordSaved = (record: PullRecord) => {
    const fingerprint = getRecordFingerprint(record)
    return fingerprint ? savedFingerprints.value.has(fingerprint) : false
  }

  const getPartnerSlugForGroup = (group: ScryfallCard[]) =>
    group[0] ? getMetadataKey(group[0], group, true) : null

  const getTagKeyForCard = (card: ScryfallCard, group: ScryfallCard[]) => {
    return getMetadataKey(card, group, display.usePairTags)
  }

  const shouldRenderTagPanel = (card: ScryfallCard) =>
    shouldShowTags(card)

  const getTagsForCard = (card: ScryfallCard, group: ScryfallCard[]) =>
    getTagKeyForCard(card, group)
      ? tagLookup.value[getTagKeyForCard(card, group)!] ?? []
      : []

  const hasTagEntry = (card: ScryfallCard, group: ScryfallCard[]) => {
    const status = getMetadataStateForCard(card, group).status
    return status === 'success-data' || status === 'success-empty'
  }

  const getMetadataStateForCard = (
    card: ScryfallCard,
    group: ScryfallCard[]
  ): MetadataLoadState => {
    const key = getTagKeyForCard(card, group)
    return key
      ? metadataStateLookup.value[key] ?? { status: 'idle', error: '' }
      : {
          status: 'error',
          error: 'Metadata is unavailable because this card has no safe identifier.',
        }
  }

  const getDeckCountForCard = (card: ScryfallCard, group: ScryfallCard[]) => {
    const key = getTagKeyForCard(card, group)
    return key ? metaCache.get(key)?.deckCount ?? null : null
  }

  const getTagUrlForCard = (
    card: ScryfallCard,
    group: ScryfallCard[],
    tag: EdhrecTag
  ) => {
    if (!tag.slug || !usesCommanderLink(card)) return tag.href
    const key = getTagKeyForCard(card, group)
    return key
      ? `https://edhrec.com/commanders/${key}/${tag.slug}`
      : tag.href
  }

  const metricNow = () =>
    globalThis.performance?.now?.() ?? Date.now()

  const finishWorkflowMetric = (
    workflow: ActiveDrawWorkflow,
    completed: boolean
  ) => {
    const startedAt = workflowMetricStartedAt.get(workflow.id)
    if (startedAt === undefined) return
    const error = workflowMetricErrors.get(workflow.id)
    recordDrawMetric({
      outcome: mapDrawOutcome({
        completed,
        stopReason: workflow.stopReason,
        ...(error === undefined ? {} : { error }),
      }),
      durationMs: Math.max(0, metricNow() - startedAt),
      requestCount: workflow.callsUsed,
    })
    workflowMetricStartedAt.delete(workflow.id)
    workflowMetricErrors.delete(workflow.id)
  }

  const cancelWorkflow = (
    workflow: ActiveDrawWorkflow,
    reason: DrawWorkflowStopReason
  ) => {
    workflow.cancel(reason)
    workflow.finish()
    finishWorkflowMetric(workflow, false)
    if (activeWorkflow === workflow) {
      activeWorkflow = null
      isLoading.value = false
    }
  }

  const beginWorkflow = (
    recoveryOperationFor: (
      config: DrawRequestConfig
    ) => RecoveryOperationDescriptor = (config) => ({
      kind: 'draw',
      mode: config.mode,
      options: cloneRequestOptions(config.options),
    })
  ) => {
    if (activeWorkflow) cancelWorkflow(activeWorkflow, 'superseded')
    const config = captureRequestConfig()
    errorMessage.value = ''
    if (config.colorFilter.problem) {
      errorMessage.value = config.colorFilter.problem.message
      isLoading.value = false
      recordDrawMetric({
        outcome: 'configuration-error',
        durationMs: 0,
        requestCount: 0,
      })
      return null
    }
    const recoveryOperation = recoveryOperationFor(config)
    const workflow = createDrawWorkflowContext(
      createId(),
      config,
      Date.now(),
      (error, operationId) => {
        const classifiedError =
          error instanceof AppError
            ? error
            : isScryfallRequestError(error) &&
                error.cause instanceof AppError
              ? error.cause
              : null
        if (classifiedError) {
          classifiedError.setCorrelation(operationId)
          setError(classifiedError, recoveryOperation)
        }
      }
    )
    workflowMetricStartedAt.set(workflow.id, metricNow())
    activeWorkflow = workflow
    isLoading.value = true
    return workflow
  }

  const assertCurrentWorkflow = (workflow: ActiveDrawWorkflow) => {
    if (
      activeWorkflow !== workflow ||
      workflow.signal.aborted ||
      workflow.config.signature !== getCurrentRequestSignature()
    ) {
      if (!workflow.signal.aborted) workflow.cancel('configuration')
      throw new DOMException('The draw workflow was cancelled.', 'AbortError')
    }
  }

  const finishWorkflow = (workflow: ActiveDrawWorkflow) => {
    workflow.finish()
    finishWorkflowMetric(
      workflow,
      workflow.stopReason === null && !workflowMetricErrors.has(workflow.id)
    )
    if (activeWorkflow === workflow) {
      activeWorkflow = null
      isLoading.value = false
    }
  }

  const getWorkflowErrorMessage = (
    error: unknown,
    workflow: ActiveDrawWorkflow,
    fallback: string
  ) => {
    if (
      error instanceof DrawWorkflowTimeoutError ||
      workflow.stopReason === 'timeout'
    ) {
      return new DrawWorkflowTimeoutError(DRAW_WORKFLOW_DEADLINE_MS).message
    }
    if (
      error instanceof DrawWorkflowNoMatchError ||
      workflow.stopReason === 'budget'
    ) {
      return error instanceof DrawWorkflowNoMatchError
        ? error.message
        : new DrawWorkflowNoMatchError(workflow.callBudget).message
    }
    if (workflow.stopReason === 'user') return 'Draw cancelled.'
    if (
      workflow.stopReason === 'configuration' ||
      workflow.stopReason === 'superseded'
    ) {
      return null
    }
    if (error instanceof RequestTimeoutError) {
      return `An upstream request timed out. ${error.message}`
    }
    if (isScryfallRequestError(error)) {
      if (error.cause instanceof AppError && error.cause.metadata.status === 404) {
        return 'No cards matched the active filters. Adjust Filters or retry with previous filters.'
      }
      return `Scryfall upstream failure: ${error.message}`
    }
    if (error instanceof HttpError) {
      return `EDHREC upstream failure: ${error.message}`
    }
    if (error instanceof RuntimeDataError) {
      const service = error.source === 'edhrec' ? 'EDHREC' : 'Upstream'
      return `${service} data is unavailable: ${error.message}`
    }
    if (error instanceof Error && error.name === 'AbortError') {
      return 'Draw cancelled.'
    }
    return error instanceof Error ? error.message : fallback
  }

  const handleWorkflowError = (
    error: unknown,
    workflow: ActiveDrawWorkflow,
    fallback: string
  ) => {
    if (activeWorkflow !== workflow) return
    workflowMetricErrors.set(workflow.id, error)
    const message = getWorkflowErrorMessage(error, workflow, fallback)
    workflow.reportError(error)
    if (message !== null) errorMessage.value = message
  }

  const setError = (
    error: AppError,
    operation?: RecoveryOperationDescriptor | null
  ) => {
    const operationToSave =
      operation === undefined
        ? error.type === 'network' || error.type === 'validation'
          ? {
              kind: 'draw' as const,
              mode: mode.value,
              options: cloneRequestOptions(snapshotOptions()),
            }
          : null
        : operation
    let validatedOperation: RecoveryOperationDescriptor | null = null
    if (operationToSave) {
      try {
        validatedOperation = decodeRecoveryOperation(
          JSON.parse(JSON.stringify(operationToSave))
        )
      } catch {
        validatedOperation = null
      }
      if (!validatedOperation) {
        persistenceNotice.value =
          'The failed operation could not be verified and cannot be safely retried.'
      }
    }
    const noticeAfterPersistence = persistenceNotice.value
    lastError.value = error
    lastRecoveryOperation.value = validatedOperation
    errorHistory.value.unshift(error)
    if (errorHistory.value.length > 10) {
      errorHistory.value.pop()
    }

    const mutationId = ++recoveryPersistenceMutationId
    let serialized: string
    try {
      serialized = serializeRecoveryRecord(error, validatedOperation)
    } catch (cause) {
      persistenceNotice.value =
        'This error could not be saved for recovery after a page reload.'
      getGlobalErrorLogger().logError(
        new StorageError(
          'write-failed',
          'The error recovery state could not be serialized.',
          {
            sourceId: RECOVERY_RECORD_KEY,
            operationId: error.operationId,
            requestId: error.requestId,
            originalError: cause,
          }
        ),
        'error-recovery'
      )
      return Promise.resolve(false)
    }
    persistenceNotice.value = 'Saving error recovery state…'
    return writeRecoveryRecord(serialized).then((result) => {
      if (mutationId !== recoveryPersistenceMutationId) return result.ok
      if (!result.ok) {
        persistenceNotice.value =
          'This error could not be saved for recovery after a page reload.'
        getGlobalErrorLogger().logError(
          new StorageError(
            'write-failed',
            'The error recovery state could not be saved.',
            {
              sourceId: RECOVERY_RECORD_KEY,
              operationId: error.operationId,
              requestId: error.requestId,
              originalError: result.error,
              metadata: result.localStorageError
                ? { indexedDbFallbackFailed: true }
                : {},
            }
          ),
          'error-recovery'
        )
        return false
      }
      if (result.cleanupError) {
        persistenceNotice.value =
          'The error was saved, but an older recovery copy could not be cleared and may reappear after reload.'
        getGlobalErrorLogger().logError(
          new StorageError(
            'write-failed',
            'An older recovery record could not be cleared after IndexedDB fallback.',
            {
              sourceId: RECOVERY_RECORD_KEY,
              operationId: error.operationId,
              requestId: error.requestId,
              originalError: result.cleanupError,
            }
          ),
          'error-recovery'
        )
        return true
      }
      if (persistenceNotice.value === 'Saving error recovery state…') {
        persistenceNotice.value = noticeAfterPersistence
      }
      return true
    })
  }

  const clearError = async () => {
    const mutationId = ++recoveryPersistenceMutationId
    const error = lastError.value
    const result = await clearRecoveryRecordFromBothBackends()
    if (!result.ok) {
      if (mutationId === recoveryPersistenceMutationId) {
        persistenceNotice.value =
          'The saved recovery error could not be cleared and may reappear after reload.'
        getGlobalErrorLogger().logError(
          new StorageError(
            'write-failed',
            'The saved error recovery state could not be cleared from both backends.',
            {
              sourceId: RECOVERY_RECORD_KEY,
              operationId: error?.operationId,
              requestId: error?.requestId,
              originalError: result.errors[0],
              metadata: { backendFailures: result.errors.length },
            }
          ),
          'error-recovery'
        )
      }
      return false
    }
    if (mutationId !== recoveryPersistenceMutationId) return false
    lastError.value = null
    lastRecoveryOperation.value = null
    return true
  }

  type StorageRecoveryOperation = Extract<
    RecoveryOperationDescriptor,
    { kind: 'storage' }
  >

  const reportStorageRecoveryFailure = (
    operation: StorageRecoveryOperation['operation'],
    input: StorageRecoveryOperation['input'],
    affectedTargets: string[],
    message: string,
    baseline: StorageRecoveryTarget[] | null,
    knownPartialEffects: string[] = [],
    recoveryFailure?: string,
    originalError?: unknown
  ) => {
    const recoveryOperation: StorageRecoveryOperation | null = baseline
      ? {
          kind: 'storage',
          operation,
          input,
          affectedTargets,
          baseline,
          knownPartialEffects,
        }
      : null
    if (!recoveryOperation) {
      persistenceNotice.value =
        'The failed storage operation could not be verified and cannot be safely retried.'
    }
    setError(
      new StorageError('write-failed', message, {
        metadata: recoveryFailure ? { recoveryFailure } : {},
        originalError,
      }),
      recoveryOperation
    )
  }

  const executeStorageMutation = async (
    operation: StorageRecoveryOperation['operation'],
    input: StorageRecoveryOperation['input'],
    affectedTargets: string[],
    message: string,
    action: () => boolean | Promise<boolean>
  ): Promise<boolean> => {
    const before = captureStorageRecoveryBaseline(affectedTargets)
    if (!before.ok) {
      reportStorageRecoveryFailure(
        operation,
        input,
        affectedTargets,
        message,
        null,
        [],
        before.reason,
        before.error
      )
      return false
    }

    const wasLockHeld = storageRecoveryReplayLockHeld
    storageRecoveryReplayLockHeld = true
    try {
      if (await action()) return true

      const after = captureStorageRecoveryBaseline(affectedTargets)
      const knownPartialEffects = after.ok
        ? after.value
            .filter(
              (target) =>
                before.value.find((original) => original.key === target.key)
                  ?.value !== target.value
            )
            .map((target) => target.key)
        : []
      reportStorageRecoveryFailure(
        operation,
        input,
        affectedTargets,
        message,
        after.ok ? after.value : null,
        knownPartialEffects,
        after.ok ? undefined : after.reason,
        after.ok ? undefined : after.error
      )
      return false
    } finally {
      storageRecoveryReplayLockHeld = wasLockHeld
    }
  }

  const runStorageMutation = async (
    operation: StorageRecoveryOperation['operation'],
    input: StorageRecoveryOperation['input'],
    affectedTargets: string[],
    message: string,
    action: () => boolean | Promise<boolean>
  ) => {
    if (storageRecoveryReplayLockHeld) {
      return executeStorageMutation(
        operation,
        input,
        affectedTargets,
        message,
        action
      )
    }

    const coordination = await withStorageLock(() =>
      executeStorageMutation(
        operation,
        input,
        affectedTargets,
        message,
        action
      )
    )
    if (coordination.ok) return coordination.value

    persistenceError.value = persistenceFailureMessage('unavailable')
    reportStorageRecoveryFailure(
      operation,
      input,
      affectedTargets,
      message,
      null,
      [],
      'coordination-unavailable',
      coordination.error
    )
    return false
  }

  const retryLastOperation = async () => {
    const operation = lastRecoveryOperation.value
    if (!lastError.value || !operation) return false
    let succeeded = false
    switch (operation.kind) {
      case 'draw':
        applyRecoveryInputs(operation)
        succeeded = await randomize()
        break
      case 'partner-primary':
        applyRecoveryInputs(operation)
        cards.value = [operation.primary]
        choices.value = []
        succeeded = await randomizePartnerForPrimary()
        break
      case 'commander-for-background':
        applyRecoveryInputs(operation)
        cards.value = [operation.background]
        choices.value = []
        succeeded = await randomizeCommanderForBackground()
        break
      case 'partner-choice':
        applyRecoveryInputs(operation)
        cards.value = []
        choices.value = operation.choices.map((choice) => ({
          id: choice.id,
          cards: choice.cards.map((card) => ({ ...card })),
        }))
        succeeded = await randomizePartnerForChoice(operation.choiceIndex)
        break
      case 'storage': {
        const replayed = await replayStorageRecovery(
          operation.baseline,
          operation.affectedTargets,
          async () => {
            storageRecoveryReplayLockHeld = true
            try {
              return await replayStorageOperation(operation)
            } finally {
              storageRecoveryReplayLockHeld = false
            }
          }
        )
        if (!replayed.ok) {
          const message =
            replayed.reason === 'conflict'
              ? 'Storage changed since this operation failed. Review the current data and start a fresh operation.'
              : 'Storage could not be verified or coordinated, so this operation was not retried.'
          persistenceNotice.value = message
          setError(
            new StorageError('write-failed', message, {
              metadata: { recoveryFailure: replayed.reason },
              originalError: replayed.error,
            }),
            null
          )
          return false
        }
        succeeded = replayed.value
        break
      }
    }
    return succeeded ? clearError() : false
  }

  const clearCacheAndRetry = async () => {
    if (!lastError.value) return false
    const cleared = await clearCache()
    if (!cleared.ok) {
      setError(
        new StorageError(
          cleared.kind === 'quota' ? 'quota-exceeded' : 'write-failed',
          'The response cache could not be cleared before retrying.',
          { originalError: cleared.error }
        )
      )
      return false
    }
    return retryLastOperation()
  }

  const resetState = async () => {
    if (!(await clearNetworkCache())) return false
    if (!(await clearError())) return false
    errorMessage.value = ''
    showingCachedData.value = false
    cards.value = []
    choices.value = []
    sparkPalette.value = null
    resultProvenance.value = null
    return true
  }

  const cancelActiveRequest = () => {
    if (!activeWorkflow) return false
    const workflow = activeWorkflow
    cancelWorkflow(workflow, 'user')
    errorMessage.value = 'Draw cancelled.'
    return true
  }

  const invalidateResultsForConfiguration = () => {
    if (activeWorkflow) cancelWorkflow(activeWorkflow, 'configuration')
    cards.value = []
    choices.value = []
    sparkPalette.value = null
    resultProvenance.value = null
    showingCachedData.value = false
    errorMessage.value = ''
  }

  const getEdhrecMeta = async (
    slug: string,
    signal: AbortSignal,
    workflow?: ActiveDrawWorkflow,
    operationId?: string
  ) => {
    if (!slug) {
      throw new RuntimeDataError(
        'edhrec',
        'identifier',
        'this card has no EDHREC-compatible identifier'
      )
    }
    const cached = metaCache.get(slug)
    if (cached) return cached
    if (!AUTOMATED_EDHREC_METADATA_ENABLED) {
      throw new Error('Automated EDHREC metadata is disabled in this build.')
    }
    const { fetchCommanderMeta } = await import('../services/edhrec')
    const meta = await fetchCommanderMeta(
      slug,
      signal,
      workflow?.config.cacheOptions ?? cacheOptions.value,
      workflow?.consumeCalls,
      workflow?.id ?? operationId
    )
    metaCache.set(slug, meta)
    return meta
  }

  const passesDeckLimit = async (
    card: ScryfallCard,
    workflow: ActiveDrawWorkflow
  ) => {
    const config = workflow.config
    if (!AUTOMATED_EDHREC_METADATA_ENABLED || !config.options.limitByDecks) {
      return true
    }
    if (isBackgroundCard(card)) return true
    if (
      !Number.isFinite(config.options.maxDecks) ||
      config.options.maxDecks <= 0
    ) {
      return true
    }
    if (config.options.useRankCutoff) return true
    if (config.mode === 'spark') return true
    const meta = await getEdhrecMeta(getCardSlug(card), workflow.signal, workflow)
    if (meta.deckCount === null) {
      throw new Error('EDHREC deck counts are unavailable for this commander.')
    }
    return meta.deckCount < config.options.maxDecks
  }

  const fetchCardMatchingFilters = async (
    workflow: ActiveDrawWorkflow,
    query: string,
    optionsOverrides?: {
      colorFilter?: CompiledColorFilter
      palette?: readonly string[] | null
      extraFilter?: (card: ScryfallCard) => boolean
      asyncFilter?: (
        card: ScryfallCard,
        workflow: ActiveDrawWorkflow
      ) => Promise<boolean>
      useRankedRandom?: boolean
    }
  ) => {
    const config = workflow.config
    const colorFilter = optionsOverrides?.colorFilter ?? config.colorFilter
    const palette = optionsOverrides?.palette
    const extraFilter = optionsOverrides?.extraFilter ?? (() => true)
    const asyncFilter = optionsOverrides?.asyncFilter ?? (async () => true)
    const useRankedRandom = optionsOverrides?.useRankedRandom ?? false
    const constrainedQuery = joinQuery(
      query,
      colorFilter.getScryfallClause(palette)
    )

    while (true) {
      const card = useRankedRandom
        ? await fetchRankedRandomCard(
            constrainedQuery,
            workflow.signal,
            workflow.consumeCalls,
            workflow.id
          )
        : await fetchRandomCard(
            constrainedQuery,
            workflow.signal,
            workflow.consumeCalls,
            workflow.id
          )
      if (
        !colorFilter.matchesCandidate(card, palette) ||
        !extraFilter(card)
      ) {
        continue
      }
      if (await asyncFilter(card, workflow)) {
        return card
      }
    }
  }

  const fetchPartnerForCard = async (
    primary: ScryfallCard,
    workflow: ActiveDrawWorkflow
  ) => {
    const config = workflow.config
    const pairColorFilter = config.pairColorFilter
    const partnerKind = getPartnerKind(primary)
    if (!partnerKind) return null
    const variant = getPartnerVariant(primary)
    if (partnerKind === 'partner_with') {
      const partnerName = getPartnerWithName(primary)
      if (!partnerName) {
        throw new CandidateMismatchError(
          'Unable to find a named partner for this commander.'
        )
      }
      let usedStaleCache = false
      // Scryfall classifies printings, not names or oracle identities. A constrained
      // exact-name query allows Magic equivalents and cannot reuse unrestricted named cache.
      const exclusion = universesBeyondClause(config.mode, config.options)
      const escapedName = partnerName.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
      const partner = exclusion
        ? await fetchRandomCard(
            joinQuery(`!"${escapedName}"`, 'legal:commander', exclusion),
            workflow.signal,
            workflow.consumeCalls,
            workflow.id
          )
        : await fetchCardByExactName(
            partnerName,
            workflow.signal,
            config.cacheOptions,
            () => { usedStaleCache = true },
            workflow.consumeCalls,
            workflow.id
          )
      if (!(await passesDeckLimit(partner, workflow))) {
        throw new CandidateMismatchError(
          'That named partner does not meet the active deck limit.'
        )
      }
      if (!isLegalPartnerPair(primary, partner)) {
        throw new CandidateMismatchError(
          'That card is not the named partner for this commander.'
        )
      }
      if (
        !pairColorFilter.matchesResult([primary, partner])
      ) {
        throw new CandidateMismatchError(
          `That partner pair does not match ${pairColorFilter.ui.summary}.`
        )
      }
      if (usedStaleCache) workflowsUsingStaleCache.add(workflow)
      return partner
    }
    if (partnerKind === 'choose_background') {
      return fetchCardMatchingFilters(workflow, config.queries.background, {
        colorFilter: pairColorFilter,
        extraFilter: (card) =>
          isLegalPartnerPair(primary, card) &&
          pairColorFilter.matchesResult([primary, card]),
      })
    }
    if (partnerKind === 'friends_forever') {
      return fetchCardMatchingFilters(workflow, config.queries.friendsForever, {
        colorFilter: pairColorFilter,
        extraFilter: (card) =>
          isLegalPartnerPair(primary, card) &&
          pairColorFilter.matchesResult([primary, card]),
        asyncFilter: passesDeckLimit,
      })
    }
    if (partnerKind === 'doctors_companion') {
      return fetchCardMatchingFilters(workflow, config.queries.doctors, {
        colorFilter: pairColorFilter,
        extraFilter: (card) =>
          isLegalPartnerPair(primary, card) &&
          pairColorFilter.matchesResult([primary, card]),
        asyncFilter: passesDeckLimit,
      })
    }
    return fetchCardMatchingFilters(workflow, config.queries.genericPartner, {
      colorFilter: pairColorFilter,
      extraFilter: (card) =>
        isLegalPartnerPair(primary, card) &&
        getPartnerKind(card) === 'partner' &&
        getPartnerVariant(card) === variant &&
        pairColorFilter.matchesResult([primary, card]),
      asyncFilter: passesDeckLimit,
    })
  }

  const fetchCommanderForBackground = async (
    background: ScryfallCard,
    workflow: ActiveDrawWorkflow
  ) =>
    fetchCardMatchingFilters(
      workflow,
      workflow.config.queries.chooseBackgroundCommander,
      {
        colorFilter: workflow.config.pairColorFilter,
        extraFilter: (card) =>
          isLegalPartnerPair(card, background) &&
          getPartnerKind(card) === 'choose_background' &&
          workflow.config.pairColorFilter.matchesResult([card, background]),
        asyncFilter: passesDeckLimit,
        useRankedRandom: workflow.config.options.useRankCutoff,
      }
    )

  const fetchPartnerPair = async (workflow: ActiveDrawWorkflow) => {
    const config = workflow.config
    while (true) {
      const primary = await fetchCardMatchingFilters(workflow, config.queries.partnerPool, {
        extraFilter: (card) => getPartnerKind(card) !== null,
        colorFilter: config.pairColorFilter,
        asyncFilter: passesDeckLimit,
        useRankedRandom: config.options.useRankCutoff,
      })
      try {
        const partner = await fetchPartnerForCard(primary, workflow)
        if (
          partner &&
          isLegalPartnerPair(primary, partner) &&
          config.pairColorFilter.matchesResult([primary, partner])
        ) {
          return requireLegalPartnerPair(primary, partner)
        }
      } catch (error) {
        if (error instanceof CandidateMismatchError) continue
        throw error
      }
    }
  }

  const buildRecord = (
    cardsToRecord: ScryfallCard[],
    choiceRecords: CommanderChoice[] | undefined,
    provenance: ResultProvenance
  ): PullRecord =>
    snapshotPullRecord({
      id: createId(),
      createdAt: new Date().toISOString(),
      mode: provenance.mode,
      options: cloneRequestOptions(provenance.options),
      cards: cardsToRecord,
      choices: choiceRecords,
    })

  const createPersistedPayload = (): PersistedStateV2 => {
    const persistedPanel =
      activePanel.value === 'history' || activePanel.value === 'saved'
        ? activePanel.value
        : null
    return {
      version: PERSISTED_STATE_VERSION,
      view: persistedPanel ?? view.value,
      mode: mode.value,
      options: {
        ...options,
        limitByDecks: AUTOMATED_EDHREC_METADATA_ENABLED
          ? options.limitByDecks
          : false,
      },
      display: {
        ...display,
        showTags: AUTOMATED_EDHREC_METADATA_ENABLED
          ? display.showTags
          : false,
      },
      cache: { ...cacheSettings },
      performance: { ...performance },
      theme: theme.value,
      history: history.value,
      saved: saved.value,
    }
  }

  const handlePersistenceFlush = (result: PersistenceFlushResult) => {
    if (result.ok) {
      if (result.partitions.length > 0 && persistenceError.value) {
        persistenceNotice.value = 'Changes are saved to this browser again.'
      }
      if (result.partitions.length > 0) persistenceError.value = ''
      if (result.partitions.length > 0) {
        persistenceNotice.value = 'Changes are saved to this browser.'
      }
      return
    }
    persistenceNotice.value = ''
    persistenceError.value = persistenceFailureMessage(result.kind)
  }

  const withPersistenceWatchSuppressed = (action: () => void) => {
    const wasSuppressed = suppressPersistenceWatch
    suppressPersistenceWatch = true
    try {
      action()
    } finally {
      suppressPersistenceWatch = wasSuppressed
    }
  }

  const applyRemotePersistencePartition = <
    Partition extends PersistedPartition,
  >(
    partition: Partition,
    value: PersistedPartitionValues[Partition]
  ) => {
    withPersistenceWatchSuppressed(() => {
      if (partition === 'history') {
        history.value = (value as PersistedPartitionValues['history']).map(
          snapshotPullRecord
        )
        return
      }
      if (partition === 'saved') {
        saved.value = (value as PersistedPartitionValues['saved']).map(
          snapshotPullRecord
        )
        return
      }

      const preferences = value as PersistedPartitionValues['preferences']
      const previousSignature = getCurrentRequestSignature()
      suppressQueryInvalidation = true
      try {
        view.value = 'draw'
        activePanel.value =
          preferences.view === 'history' || preferences.view === 'saved'
            ? preferences.view
            : null
        mode.value = preferences.mode
        Object.assign(options, {
          ...preferences.options,
          selectedColors: [...preferences.options.selectedColors],
          limitByDecks: AUTOMATED_EDHREC_METADATA_ENABLED
            ? preferences.options.limitByDecks
            : false,
        })
        Object.assign(display, {
          ...preferences.display,
          showTags: AUTOMATED_EDHREC_METADATA_ENABLED
            ? preferences.display.showTags
            : false,
        })
        Object.assign(cacheSettings, preferences.cache)
        Object.assign(performance, preferences.performance)
        theme.value = preferences.theme
      } finally {
        suppressQueryInvalidation = false
      }
      if (getCurrentRequestSignature() !== previousSignature) {
        invalidateResultsForConfiguration()
      }
    })
  }

  persistenceCoordinator = createPersistenceCoordinator({
    writerId: createPersistenceWriterId(),
    initial: loadedPersistence,
    getState: createPersistedPayload,
    onRemotePartition: applyRemotePersistencePartition,
    onFlush: handlePersistenceFlush,
    onPending: () => {
      persistenceNotice.value = 'Saving changes to this browser…'
    },
  })

  const persistCurrentState = async (
    partitions: readonly PersistedPartition[] = PERSISTED_PARTITIONS
  ): Promise<boolean> => {
    const coordinator = persistenceCoordinator
    if (!coordinator) return false
    coordinator.schedule(partitions)
    let result = storageRecoveryReplayLockHeld
      ? coordinator.flushWhileLocked()
      : await coordinator.flush()
    if (!result.ok && result.kind === 'quota') {
      const cacheResult = storageRecoveryReplayLockHeld
        ? clearCacheWhileLocked()
        : await clearCache()
      if (!cacheResult.ok) {
        persistenceError.value = persistenceFailureMessage(cacheResult.kind)
        return false
      }
      result = storageRecoveryReplayLockHeld
        ? coordinator.flushWhileLocked()
        : await coordinator.retry()
    }
    return result.ok
  }

  const persistRollback = (partitions: readonly PersistedPartition[]) => {
    persistenceCoordinator?.schedule(partitions)
    if (!storageRecoveryReplayLockHeld) return
    const result = persistenceCoordinator?.flushWhileLocked()
    if (result && !result.ok) {
      persistenceError.value = persistenceFailureMessage(result.kind)
    }
  }

  if (loadedPersistence.needsMigration) {
    void persistCurrentState()
  }

  const retryPersistence = async () =>
    pendingDurabilityAction
      ? pendingDurabilityAction()
      : persistCurrentState()
  const dismissPersistenceNotice = () => {
    persistenceNotice.value = ''
  }

  const addHistory = async (record: PullRecord) => {
    const snapshot = snapshotPullRecord(record)
    return runStorageMutation(
      'add-history',
      { record: snapshot },
      [CACHE_KEY, PERSISTED_PARTITION_KEYS.history],
      'Randomander could not save this pull to History.',
      async () => {
        if (history.value.some((entry) => entry.id === snapshot.id)) {
          return persistCurrentState(['history'])
        }
        withPersistenceWatchSuppressed(() => {
          history.value = prependHistoryRecord(history.value, snapshot, MAX_HISTORY)
        })
        return persistCurrentState(['history'])
      }
    )
  }

  const saveRecord = async (
    record: PullRecord,
    saveOptions: SaveRecordOptions = {}
  ): Promise<boolean> => {
    const snapshot = snapshotPullRecord(record)
    const fingerprint = getRecordFingerprint(snapshot)
    if (!fingerprint) return false
    const exists = saved.value.some(
      (item) => getRecordFingerprint(item) === fingerprint
    )
    if (exists) return false
    if (saved.value.length >= MAX_SAVED && !saveOptions.replaceOldest) {
      return false
    }
    return runStorageMutation(
      'save-record',
      { record: snapshot, saveOptions },
      [CACHE_KEY, PERSISTED_PARTITION_KEYS.saved],
      'Randomander could not save this pull to Saved.',
      async () => {
        const previousSaved = saved.value
        withPersistenceWatchSuppressed(() => {
          saved.value = saveOptions.replaceOldest
            ? [snapshot, ...saved.value].slice(0, MAX_SAVED)
            : [snapshot, ...saved.value]
        })
        if (!(await persistCurrentState(['saved']))) {
          withPersistenceWatchSuppressed(() => {
            saved.value = previousSaved
          })
          persistRollback(['saved'])
          return false
        }
        return true
      }
    )
  }

  const saveCurrent = async (saveOptions: SaveRecordOptions = {}) => {
    if (!hasResults.value || isCurrentSaved.value) return false
    const provenance =
      resultProvenance.value ?? provenanceFromConfig(captureRequestConfig())
    const record = buildRecord(cards.value, choices.value, provenance)
    return saveRecord(record, saveOptions)
  }

  const loadRecord = (record: PullRecord) => {
    const snapshot = snapshotPullRecord(record)
    if (activeWorkflow) cancelWorkflow(activeWorkflow, 'superseded')
    suppressQueryInvalidation = true
    try {
      mode.value = snapshot.mode
      Object.assign(options, {
        ...snapshot.options,
        limitByDecks: AUTOMATED_EDHREC_METADATA_ENABLED
          ? snapshot.options.limitByDecks
          : false,
      })
      cards.value = snapshot.cards ?? []
      choices.value = snapshot.choices ?? []
      sparkPalette.value = null
      resultProvenance.value = Object.freeze({
        mode: snapshot.mode,
        options: Object.freeze({
          ...snapshot.options,
          selectedColors: Object.freeze([
            ...snapshot.options.selectedColors,
          ]),
        }),
      })
      errorMessage.value = ''
      showingCachedData.value = false
      isLoading.value = false
    } finally {
      suppressQueryInvalidation = false
    }
    view.value = 'draw'
    activePanel.value = null
  }

  const removeSaved = async (id: string) => {
    const nextSaved = saved.value.filter((record) => record.id !== id)
    if (nextSaved.length === saved.value.length) return false
    return runStorageMutation(
      'remove-saved',
      { id },
      [CACHE_KEY, PERSISTED_PARTITION_KEYS.saved],
      'Randomander could not remove this pull from Saved.',
      async () => {
        const previousSaved = saved.value
        withPersistenceWatchSuppressed(() => {
          saved.value = nextSaved
        })
        if (!(await persistCurrentState(['saved']))) {
          withPersistenceWatchSuppressed(() => {
            saved.value = previousSaved
          })
          persistRollback(['saved'])
          return false
        }
        return true
      }
    )
  }

  const clearHistoryWithRecovery = async (allowEmpty: boolean) => {
    if (!allowEmpty && history.value.length === 0) return false
    return runStorageMutation(
      'clear-history',
      null,
      [CACHE_KEY, PERSISTED_PARTITION_KEYS.history],
      'Randomander could not clear History.',
      async () => {
        const previousHistory = history.value
        withPersistenceWatchSuppressed(() => {
          history.value = []
        })
        if (!(await persistCurrentState(['history']))) {
          withPersistenceWatchSuppressed(() => {
            history.value = previousHistory
          })
          persistRollback(['history'])
          return false
        }
        return true
      }
    )
  }

  const clearHistory = () => clearHistoryWithRecovery(false)

  const clearSavedWithRecovery = async (allowEmpty: boolean) => {
    if (!allowEmpty && saved.value.length === 0) return false
    return runStorageMutation(
      'clear-saved',
      null,
      [CACHE_KEY, PERSISTED_PARTITION_KEYS.saved],
      'Randomander could not clear Saved.',
      async () => {
        const previousSaved = saved.value
        withPersistenceWatchSuppressed(() => {
          saved.value = []
        })
        if (!(await persistCurrentState(['saved']))) {
          withPersistenceWatchSuppressed(() => {
            saved.value = previousSaved
          })
          persistRollback(['saved'])
          return false
        }
        return true
      }
    )
  }

  const clearSaved = () => clearSavedWithRecovery(false)

  const replayStorageOperation = async (
    operation: StorageRecoveryOperation
  ): Promise<boolean> => {
    switch (operation.operation) {
      case 'add-history':
        return operation.input && 'record' in operation.input
          ? addHistory(operation.input.record)
          : false
      case 'save-record':
        if (!operation.input || !('saveOptions' in operation.input)) {
          return false
        }
        {
          const { record, saveOptions } = operation.input
          return saved.value.some(
            (savedRecord) =>
              getRecordFingerprint(savedRecord) ===
              getRecordFingerprint(record)
          )
            ? true
            : saveRecord(record, saveOptions)
        }
      case 'remove-saved':
        if (!operation.input || !('id' in operation.input)) return false
        {
          const { id } = operation.input
          return saved.value.every((record) => record.id !== id)
            ? true
            : removeSaved(id)
        }
      case 'clear-history':
        return clearHistoryWithRecovery(true)
      case 'clear-saved':
        return clearSavedWithRecovery(true)
      case 'clear-network-cache':
        return clearNetworkCache()
      case 'clear-all-local-data':
        return clearAllLocalData()
    }
  }

  const resetOptions = () => {
    Object.assign(options, defaultOptions)
  }

  const commitWorkflowResult = async (
    workflow: ActiveDrawWorkflow,
    result: {
      cards: ScryfallCard[]
      choices?: CommanderChoice[]
      sparkPalette?: string[] | null
    }
  ) => {
    assertCurrentWorkflow(workflow)
    const provenance = provenanceFromConfig(workflow.config)
    resultProvenance.value = provenance
    showingCachedData.value = workflowsUsingStaleCache.has(workflow)
    cards.value = result.choices ? [] : result.cards
    choices.value = result.choices ?? []
    sparkPalette.value = result.sparkPalette ?? null
    await addHistory(buildRecord(result.cards, result.choices, provenance))
  }

  const randomize = async () => {
    const workflow = beginWorkflow()
    if (!workflow) return false
    const config = workflow.config
    const nextCards: ScryfallCard[] = []
    try {
      if (config.isChoiceMode) {
        const nextChoices: CommanderChoice[] = []
        const seenIds = new Set<string>()
        for (let i = 0; i < 2; i += 1) {
          if (config.mode === 'partner') {
            let pair: [ScryfallCard, ScryfallCard]
            do {
              pair = await fetchPartnerPair(workflow)
            } while (pair.some((card) => seenIds.has(card.id)))
            pair.forEach((card) => seenIds.add(card.id))
            nextChoices.push({ id: createId(), cards: pair })
          } else {
            let card: ScryfallCard
            do {
              card = await fetchCardMatchingFilters(
                workflow,
                config.queries.commander,
                {
                  asyncFilter: passesDeckLimit,
                  useRankedRandom: config.options.useRankCutoff,
                }
              )
            } while (seenIds.has(card.id))
            seenIds.add(card.id)
            nextChoices.push({ id: createId(), cards: [card] })
          }
        }
        await commitWorkflowResult(workflow, { cards: [], choices: nextChoices })
      } else if (config.mode === 'partner') {
        const pair = await fetchPartnerPair(workflow)
        nextCards.push(...pair)
        await commitWorkflowResult(workflow, { cards: nextCards })
      } else if (config.mode === 'commander') {
        const card = await fetchCardMatchingFilters(
          workflow,
          config.queries.commander,
          {
            asyncFilter: passesDeckLimit,
            useRankedRandom: config.options.useRankCutoff,
          }
        )
        nextCards.push(card)
        await commitWorkflowResult(workflow, { cards: nextCards })
      } else {
        const nextSparkPalette = config.colorFilter.pickSparkPalette()
        const seenIds = new Set<string>()
        do {
          nextCards.length = 0
          seenIds.clear()
          for (let i = 0; i < config.drawCount; i += 1) {
            let card: ScryfallCard
            do {
              card = await fetchCardMatchingFilters(
                workflow,
                config.queries.spark,
                {
                  palette: nextSparkPalette,
                }
              )
            } while (seenIds.has(card.id))
            seenIds.add(card.id)
            nextCards.push(card)
          }
        } while (
          !config.colorFilter.matchesResult(nextCards, nextSparkPalette)
        )
        await commitWorkflowResult(workflow, {
          cards: nextCards,
          sparkPalette: nextSparkPalette ? [...nextSparkPalette] : null,
        })
      }
      await nextTick()
      return true
    } catch (error) {
      handleWorkflowError(
        error,
        workflow,
        'Unable to fetch a random card.'
      )
      return false
    } finally {
      finishWorkflow(workflow)
    }
  }

  const randomizePartnerForPrimary = async () => {
    const primary = primaryCard.value
    if (!primary) return false
    const workflow = beginWorkflow((config) => ({
      kind: 'partner-primary',
      mode: config.mode,
      options: cloneRequestOptions(config.options),
      primary,
    }))
    if (!workflow) return false
    try {
      const partner = await fetchPartnerForCard(primary, workflow)
      if (!partner) {
        throw new Error("This commander doesn't have a compatible partner.")
      }
      assertCurrentWorkflow(workflow)
      const provenance = provenanceFromConfig(workflow.config)
      cards.value = requireLegalPartnerPair(primary, partner)
      choices.value = []
      sparkPalette.value = null
      resultProvenance.value = provenance
      showingCachedData.value = workflowsUsingStaleCache.has(workflow)
      await addHistory(buildRecord(cards.value, undefined, provenance))
      return true
    } catch (error) {
      handleWorkflowError(error, workflow, 'Unable to fetch a partner.')
      return false
    } finally {
      finishWorkflow(workflow)
    }
  }

  const randomizePartnerForChoice = async (index: number) => {
    const choice = choices.value[index]
    const primary = choice?.cards[0]
    if (!primary) return false
    const recoveryChoices = choices.value.map((currentChoice) => ({
      id: currentChoice.id,
      cards: currentChoice.cards.map((card) => ({ ...card })),
    }))
    const workflow = beginWorkflow((config) => ({
      kind: 'partner-choice',
      mode: config.mode,
      options: cloneRequestOptions(config.options),
      choiceIndex: index,
      choices: recoveryChoices,
    }))
    if (!workflow) return false
    try {
      const primaryIsBackground = isBackgroundCard(primary)
      const companion = primaryIsBackground
        ? await fetchCommanderForBackground(primary, workflow)
        : await fetchPartnerForCard(primary, workflow)
      if (!companion) {
        throw new Error(
          primaryIsBackground
            ? "This Background doesn't have a compatible commander."
            : "This commander doesn't have a compatible partner."
        )
      }
      assertCurrentWorkflow(workflow)
      const currentChoice = choices.value[index]
      if (!currentChoice || currentChoice.id !== choice.id) {
        throw new DOMException('The draw workflow was cancelled.', 'AbortError')
      }
      choices.value[index] = {
        ...currentChoice,
        cards: primaryIsBackground
          ? requireLegalPartnerPair(companion, primary)
          : requireLegalPartnerPair(primary, companion),
      }
      const provenance = provenanceFromConfig(workflow.config)
      resultProvenance.value = provenance
      showingCachedData.value = showingCachedData.value || workflowsUsingStaleCache.has(workflow)
      await addHistory(buildRecord([], choices.value, provenance))
      return true
    } catch (error) {
      handleWorkflowError(error, workflow, 'Unable to fetch a partner.')
      return false
    } finally {
      finishWorkflow(workflow)
    }
  }

  const randomizeCommanderForBackground = async () => {
    const background = primaryCard.value
    if (!isBackgroundCard(background)) return false
    const workflow = beginWorkflow((config) => ({
      kind: 'commander-for-background',
      mode: config.mode,
      options: cloneRequestOptions(config.options),
      background,
    }))
    if (!workflow) return false
    try {
      const commander = await fetchCommanderForBackground(background, workflow)
      assertCurrentWorkflow(workflow)
      const provenance = provenanceFromConfig(workflow.config)
      cards.value = requireLegalPartnerPair(commander, background)
      choices.value = []
      sparkPalette.value = null
      resultProvenance.value = provenance
      showingCachedData.value = false
      await addHistory(buildRecord(cards.value, undefined, provenance))
      return true
    } catch (error) {
      handleWorkflowError(error, workflow, 'Unable to fetch a commander.')
      return false
    } finally {
      finishWorkflow(workflow)
    }
  }

  const getMetadataTargetsForGroups = (groups: ScryfallCard[][]) => {
    return getMetadataTargets(groups, {
      enabled: AUTOMATED_EDHREC_METADATA_ENABLED,
      mode: mode.value,
      showTags: display.showTags,
      usePairTags: display.usePairTags,
    })
  }

  const metadataFailureMessage = getMetadataFailureMessage

  const abortMetadataRequests = () => {
    tagRequestId.value += 1
    tagController.value?.abort()
    tagController.value = null
  }

  const clearMetadataMemory = () => {
    abortMetadataRequests()
    tagLookup.value = {}
    metadataStateLookup.value = {}
    metaCache.clear()
  }

  const loadTagsForGroups = async (
    groups: ScryfallCard[][],
    forceKeys: ReadonlySet<string> = new Set()
  ) => {
    if (
      !AUTOMATED_EDHREC_METADATA_ENABLED ||
      !display.showTags ||
      mode.value === 'spark' ||
      !metadataSurfaceVisible.value
    ) {
      return
    }
    const targets = getMetadataTargetsForGroups(groups)
    if (targets.size === 0) return

    const missing = Array.from(targets.keys()).filter(
      (key) => {
        if (forceKeys.has(key)) return true
        const state = metadataStateLookup.value[key]?.status ?? 'idle'
        return state === 'idle'
      }
    )
    if (missing.length === 0) return

    const requestId = tagRequestId.value + 1
    tagRequestId.value = requestId
    const operationId = createId()
    const current = new AbortController()
    tagController.value?.abort()
    tagController.value = current
    metadataStateLookup.value = {
      ...metadataStateLookup.value,
      ...Object.fromEntries(
        missing.map((key) => [key, { status: 'loading', error: '' }])
      ),
    }

    await Promise.all(
      missing.map(async (slug) => {
        try {
          const candidates = targets.get(slug) ?? [slug]
          let meta: EdhrecMeta | null = null
          let lastError: unknown = null
          for (const candidate of candidates) {
            try {
              meta = await getEdhrecMeta(
                candidate,
                current.signal,
                undefined,
                operationId
              )
              break
            } catch (error) {
              if (error instanceof Error && error.name === 'AbortError') {
                throw error
              }
              lastError = error
            }
          }
          if (!meta) {
            throw lastError ?? new Error('No metadata response was available.')
          }
          if (tagRequestId.value !== requestId) return
          tagLookup.value = { ...tagLookup.value, [slug]: meta.tags }
          metadataStateLookup.value = {
            ...metadataStateLookup.value,
            [slug]: {
              status: meta.tags.length > 0 ? 'success-data' : 'success-empty',
              error: '',
            },
          }
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') {
            return
          }
          if (tagRequestId.value !== requestId) return
          const nextTags = { ...tagLookup.value }
          delete nextTags[slug]
          tagLookup.value = nextTags
          metadataStateLookup.value = {
            ...metadataStateLookup.value,
            [slug]: {
              status: 'error',
              error: metadataFailureMessage(error),
            },
          }
        }
      })
    )
    if (tagRequestId.value === requestId) {
      tagController.value = null
    }
  }

  const retryMetadataForCard = (
    card: ScryfallCard,
    group: ScryfallCard[]
  ) => {
    if (!AUTOMATED_EDHREC_METADATA_ENABLED) return false
    const key = getTagKeyForCard(card, group)
    if (!key) return false
    const targets = getMetadataTargetsForGroups([group])
    const candidates = targets.get(key)
    if (!candidates) return false

    const nextTags = { ...tagLookup.value }
    delete nextTags[key]
    tagLookup.value = nextTags
    candidates.forEach((candidate) => metaCache.delete(candidate))
    metadataStateLookup.value = {
      ...metadataStateLookup.value,
      [key]: { status: 'idle', error: '' },
    }
    void loadTagsForGroups([group], new Set([key]))
    return true
  }

  const openPanel = (panel: ActivePanelKey) => {
    view.value = 'draw'
    activePanel.value = panel
  }

  const closePanel = () => {
    activePanel.value = null
  }

  const openHistoryPanel = () => {
    openPanel('history')
  }

  const openSavedPanel = () => {
    openPanel('saved')
  }

  const openOptions = () => {
    openPanel('filters')
  }

  const openSettingsPanel = () => {
    openPanel('settings')
  }

  const closeOptions = () => {
    if (activePanel.value === 'filters') {
      activePanel.value = null
    }
  }

  const clearNetworkCache = async () => {
    return runStorageMutation(
      'clear-network-cache',
      null,
      [CACHE_KEY],
      'Randomander could not clear the response cache.',
      () => {
        const result = removeCacheWhileLocked()
        if (result.ok) {
          clearMetadataMemory()
          if (pendingDurabilityAction === clearNetworkCache) {
            pendingDurabilityAction = null
            persistenceError.value = ''
          }
          persistenceNotice.value =
            'Cached responses and loaded metadata were cleared.'
          return true
        }
        pendingDurabilityAction = clearNetworkCache
        persistenceNotice.value = ''
        persistenceError.value =
          `Browser storage could not clear the persistent response cache. ${persistenceFailureMessage(result.kind)}`
        return false
      }
    )
  }

  const applyClearedLocalState = () => {
    if (activeWorkflow) cancelWorkflow(activeWorkflow, 'user')
    suppressQueryInvalidation = true
    try {
      view.value = 'draw'
      activePanel.value = null
      mode.value = 'commander'
      Object.assign(options, {
        ...DEFAULT_OPTIONS,
        selectedColors: [],
        limitByDecks: false,
      })
      Object.assign(display, {
        ...DEFAULT_DISPLAY,
        showTags: AUTOMATED_EDHREC_METADATA_ENABLED
          ? DEFAULT_DISPLAY.showTags
          : false,
      })
      Object.assign(cacheSettings, DEFAULT_CACHE)
      Object.assign(performance, DEFAULT_PERFORMANCE)
      theme.value = 'system'
      history.value = []
      saved.value = []
      cards.value = []
      choices.value = []
      sparkPalette.value = null
      resultProvenance.value = null
      metadataSurfaceVisible.value = false
      errorMessage.value = ''
      isLoading.value = false
    } finally {
      suppressQueryInvalidation = false
    }
  }

  const clearAllLocalData = async () => {
    return runStorageMutation(
      'clear-all-local-data',
      null,
      [
        CACHE_KEY,
        LEGACY_PERSISTED_STATE_KEY,
        ...Object.values(PERSISTED_PARTITION_KEYS),
      ],
      'Randomander could not clear all local data.',
      () => {
        const cacheResult = removeCacheWhileLocked()
        if (!cacheResult.ok) {
          pendingDurabilityAction = clearAllLocalData
          persistenceNotice.value = ''
          persistenceError.value =
            `Local data was left unchanged because the response cache could not be cleared. ${persistenceFailureMessage(cacheResult.kind)}`
          return false
        }

        const stateResult = persistenceCoordinator?.clearWhileLocked() ?? {
          ok: false as const,
          kind: 'unavailable' as const,
          error: new Error('Browser persistence is unavailable.'),
        }
        if (!stateResult.ok) {
          pendingDurabilityAction = clearAllLocalData
          persistenceNotice.value = ''
          persistenceError.value =
            `Cached responses were cleared, but settings, History, and Saved pulls remain because browser storage could not clear them. ${persistenceFailureMessage(stateResult.kind)}`
          return false
        }

        pendingDurabilityAction = null
        clearMetadataMemory()
        suppressPersistenceWatch = true
        applyClearedLocalState()
        void nextTick(() => {
          suppressPersistenceWatch = false
        })
        persistenceError.value = ''
        persistenceNotice.value =
          'All local Randomander data was cleared from this browser.'
        return true
      }
    )
  }

  const applyPerformancePreset = (preset: 'standard' | 'low-power') => {
    const useLowPower = preset === 'low-power'
    performance.reduceMotion = useLowPower
    performance.simplifyBackdrop = useLowPower
    performance.reduceTransparency = useLowPower

    if (useLowPower) {
      display.showAmbient = false
    }
  }

  const setMetadataSurfaceVisible = (visible: boolean) => {
    metadataSurfaceVisible.value = visible
  }

  watch(
    [
      () => mode.value,
      () => options.colorCount,
      () => options.colorCountMode,
      () => universesBeyondClause(mode.value, options),
      () => options.excludeGameChangers,
      () => options.selectedColors,
      () => options.limitByDecks,
      () => options.maxDecks,
      () => options.twoChoices,
      () => options.useRankCutoff,
    ],
    () => {
      if (!suppressQueryInvalidation) invalidateResultsForConfiguration()
    },
    { deep: true, flush: 'sync' }
  )

  watch(
    [() => mode.value, () => options.colorCount],
    () => {
      if (mode.value !== 'spark') {
        options.excludeGameChangers = false
      }
      sparkPalette.value = null
      if (mode.value === 'spark') {
        options.twoChoices = false
        choices.value = []
        options.limitByDecks = false
        options.useRankCutoff = false
      }
    },
    { flush: 'sync' }
  )

  watch(
    () => options.selectedColors,
    () => {
      sparkPalette.value = null
    },
    { deep: true, flush: 'sync' }
  )

  watch(
    () => options.useRankCutoff,
    (value) => {
      if (value) {
        options.limitByDecks = false
      }
    },
    { flush: 'sync' }
  )

  watch(
    () => options.twoChoices,
    (value) => {
      if (value) {
        cards.value = []
      } else {
        choices.value = []
      }
    },
    { flush: 'sync' }
  )

  watch(
    [
      cards,
      choices,
      mode,
      metadataSurfaceVisible,
      () => display.showTags,
      () => display.usePairTags,
    ],
    () => {
      if (!display.showTags || mode.value === 'spark' || !metadataSurfaceVisible.value) {
        return
      }
      const groups = getGroupsForState(cards.value, isChoiceMode.value ? choices.value : undefined)
      if (groups.length === 0) return
      loadTagsForGroups(groups)
    },
    { deep: true }
  )

  watch(
    [view, activePanel, mode, options, display, cacheSettings, performance, theme],
    () => {
      if (suppressPersistenceWatch) return
      persistenceCoordinator?.schedule(['preferences'])
    },
    { deep: true, flush: 'sync' }
  )

  watch(
    history,
    () => {
      if (suppressPersistenceWatch) return
      persistenceCoordinator?.schedule(['history'])
      persistenceCoordinator?.flush()
    },
    { deep: true, flush: 'sync' }
  )

  watch(
    saved,
    () => {
      if (suppressPersistenceWatch) return
      persistenceCoordinator?.schedule(['saved'])
      persistenceCoordinator?.flush()
    },
    { deep: true, flush: 'sync' }
  )

  const getColorOptionLabel = (option: { value: ColorCount; label: string }) => {
    if (option.value === 'any') return 'Any colors'
    return formatColorCountLabel(option.value, options.colorCountMode)
  }

  return {
    view,
    activePanel,
    mode,
    options,
    display,
    cacheSettings,
    performance,
    theme,
    history,
    saved,
    cards,
    choices,
    sparkPalette,
    isLoading,
    errorMessage,
    showingCachedData,
    lastError,
    recoveryReady,
    lastRecoveryOperation,
    errorHistory,
    persistenceError,
    persistenceNotice,
    metadataStateLookup,
    isOptionsOpen,
    isCurrentSaved,
    drawCount,
    primaryCard,
    primaryPartnerKind,
    canRandomizePartner,
    isChoiceMode,
    hasResults,
    colorCountNumber,
    selectedColorSet,
    allowedColors,
    colorFilterLabel,
    colorFilterProblem,
    colorComparisonDescription,
    sparkPaletteLabel,
    modeLabel,
    stageTitle,
    summaryChips,
    colorLabel,
    choiceLabel,
    statusText,
    isFirstLoad,
    partnerButtonLabel,
    commanderQuery,
    sparkQuery,
    partnerPoolQuery,
    genericPartnerQuery,
    friendsForeverQuery,
    doctorsQuery,
    backgroundQuery,
    usesCommanderLink,
    shouldShowTags,
    shouldRenderTagPanel,
    getTagsForCard,
    hasTagEntry,
    getMetadataStateForCard,
    getDeckCountForCard,
    getTagUrlForCard,
    getPartnerButtonLabel,
    getColorOptionLabel,
    getRecordFingerprint,
    isRecordSaved,
    randomize,
    cancelActiveRequest,
    setError,
    clearError,
    retryLastOperation,
    clearCacheAndRetry,
    resetState,
    randomizePartnerForPrimary,
    randomizePartnerForChoice,
    addHistory,
    saveRecord,
    saveCurrent,
    loadRecord,
    removeSaved,
    clearHistory,
    clearSaved,
    resetOptions,
    openHistoryPanel,
    openSavedPanel,
    openOptions,
    openSettingsPanel,
    closeOptions,
    closePanel,
    clearNetworkCache,
    clearAllLocalData,
    retryPersistence,
    dismissPersistenceNotice,
    applyPerformancePreset,
    setMetadataSurfaceVisible,
    retryMetadataForCard,
    formatColorIdentity,
    getTypeLine,
    getTagKeyForCard,
    getPartnerSlugForGroup,
    randomizeCommanderForBackground,
  }
})
