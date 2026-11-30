import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const createCardResponse = (id: string) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers(),
    json: async () => ({
      id,
      name: `Card ${id}`,
      scryfall_uri: `https://scryfall.com/card/test/${id}`,
      color_identity: [],
      image_uris: { normal: `https://cards.scryfall.io/${id}.jpg` },
    }),
  }) as Response

const createSearchResponse = (page: number, totalCards: number) => {
  const startIndex = (page - 1) * 175
  const pageLength = Math.min(175, totalCards - startIndex)

  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    json: async () => ({
      total_cards: totalCards,
      data: Array.from({ length: pageLength }, (_, index) => ({
        id: String(startIndex + index),
        name: `Card ${startIndex + index}`,
        scryfall_uri: `https://scryfall.com/card/test/${startIndex + index}`,
        color_identity: [],
      })),
    }),
  } as Response
}

describe('Scryfall request policy', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-01T10:00:00.000Z'))
    localStorage.clear()
    vi.resetModules()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each([
    ['the first card after the skipped indices', 0, 1, '40'],
    ['the end of the partially eligible first page', 134.25 / 360, 1, '174'],
    ['the start of the full middle page', 135.25 / 360, 2, '175'],
    ['the middle of the full middle page', 180.25 / 360, 2, '220'],
    ['the start of the partial final page', 310.25 / 360, 3, '350'],
    ['the end of the partial final page', 359.25 / 360, 3, '399'],
  ])(
    'samples %s uniformly across eligible cards',
    async (_description, randomValue, expectedPage, expectedId) => {
      const fetchMock = vi.fn((input: string | URL | Request) => {
        const page = Number(new URL(String(input)).searchParams.get('page') ?? '1')
        return Promise.resolve(createSearchResponse(page, 400))
      })
      vi.stubGlobal('fetch', fetchMock)
      vi.spyOn(Math, 'random').mockReturnValue(randomValue as number)
      const { fetchRankedRandomCard } = await import('../../services/scryfall')
      const onAttempt = vi.fn()

      const result = fetchRankedRandomCard('is:commander', undefined, onAttempt)
      await vi.runAllTimersAsync()

      await expect(result).resolves.toMatchObject({ id: expectedId })
      expect(fetchMock).toHaveBeenCalledTimes(expectedPage === 1 ? 1 : 2)
      expect(onAttempt).toHaveBeenCalledTimes(fetchMock.mock.calls.length)
      if (expectedPage > 1) {
        expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
          `&page=${expectedPage}`
        )
      }
    }
  )

  it('correlates ranked search requests with one operation ID', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(createSearchResponse(1, 400))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ total_cards: 'invalid', data: [] }),
      } as Response)
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(Math, 'random').mockReturnValue(0.9)
    const { fetchRankedRandomCard } = await import('../../services/scryfall')

    const request = fetchRankedRandomCard(
      'is:commander',
      undefined,
      undefined,
      'ranked-operation'
    )
    const rejection = expect(request).rejects.toMatchObject({
      operationId: 'ranked-operation',
      requestId: expect.any(String),
    })
    await vi.runAllTimersAsync()
    await rejection

    const { getGlobalErrorLogger } = await import('../../lib/errorLogger')
    const loggedError = getGlobalErrorLogger()
      .getBuffer()
      .find((entry) => entry.source === 'scryfall-service')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(loggedError).toMatchObject({
      operationId: 'ranked-operation',
      requestId: expect.any(String),
    })
  })

  it('paces independent random-card requests below the upstream limit', async () => {
    let requestNumber = 0
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(createCardResponse(String(++requestNumber)))
    )
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRandomCard } = await import('../../services/scryfall')

    const first = fetchRandomCard('is:commander')
    const second = fetchRandomCard('is:commander')

    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(149)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await expect(Promise.all([first, second])).resolves.toHaveLength(2)
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { Accept: 'application/json;q=0.9,*/*;q=0.8' },
    })
  })

  it('paces retries alongside concurrent Scryfall requests', async () => {
    const starts: number[] = []
    const fetchMock = vi.fn(() => {
      starts.push(Date.now())
      return Promise.resolve(starts.length === 1
        ? new Response('', { status: 503 })
        : createCardResponse(String(starts.length)))
    })
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRandomCard } = await import('../../services/scryfall')

    const first = fetchRandomCard('first')
    const second = fetchRandomCard('second')
    await vi.advanceTimersByTimeAsync(500)
    await expect(Promise.all([first, second])).resolves.toHaveLength(2)
    expect(starts).toHaveLength(3)
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(150)
    expect(starts[2]! - starts[1]!).toBeGreaterThanOrEqual(150)
  })

  it('blocks a pending retry when another request starts a 429 cooldown', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('', { status: 429 }))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRandomCard } = await import('../../services/scryfall')

    const first = fetchRandomCard('first')
    const firstRejection = expect(first).rejects.toMatchObject({ kind: 'rate-limit' })
    const second = fetchRandomCard('second')
    const secondRejection = expect(second).rejects.toMatchObject({ kind: 'rate-limit' })
    await vi.advanceTimersByTimeAsync(1_000)
    await Promise.all([firstRejection, secondRejection])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not retry a 429 and blocks follow-up traffic during cooldown', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Headers({ 'Retry-After': '120' }),
      } as Response)
      .mockResolvedValueOnce(createCardResponse('after-cooldown'))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRandomCard } = await import('../../services/scryfall')

    const first = fetchRandomCard('is:commander')
    const firstRejection = expect(first).rejects.toThrow(/rate-limiting.*wait/i)
    await vi.advanceTimersByTimeAsync(0)
    await firstRejection

    const blocked = fetchRandomCard('is:commander')
    const blockedRejection = expect(blocked).rejects.toThrow(
      /rate-limiting.*wait/i
    )
    await vi.advanceTimersByTimeAsync(0)
    await blockedRejection
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(59_999)
    const stillBlocked = fetchRandomCard('is:commander')
    const stillBlockedRejection = expect(stillBlocked).rejects.toThrow(
      /rate-limiting.*wait/i
    )
    await vi.advanceTimersByTimeAsync(0)
    await stillBlockedRejection
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(60_001)
    const recovered = fetchRandomCard('is:commander')
    await vi.advanceTimersByTimeAsync(0)

    await expect(recovered).resolves.toMatchObject({ id: 'after-cooldown' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('allows the next paced request to recover immediately after an offline failure', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(
        new TypeError('NetworkError when attempting to fetch resource.')
      )
      .mockRejectedValueOnce(new TypeError('NetworkError when attempting to fetch resource.'))
      .mockRejectedValueOnce(new TypeError('NetworkError when attempting to fetch resource.'))
      .mockResolvedValueOnce(createCardResponse('online'))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRandomCard } = await import('../../services/scryfall')

    const first = fetchRandomCard('is:commander')
    const firstRejection = expect(first).rejects.toMatchObject({
      kind: 'network',
      recoverable: true,
    })
    await vi.advanceTimersByTimeAsync(350)
    await firstRejection

    const recovered = fetchRandomCard('is:commander')
    await vi.advanceTimersByTimeAsync(150)

    await expect(recovered).resolves.toMatchObject({ id: 'online' })
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('cancels a queued request without sending it', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(createCardResponse('one')))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRandomCard } = await import('../../services/scryfall')
    const onAttempt = vi.fn()

    const first = fetchRandomCard('is:commander', undefined, onAttempt)
    await vi.advanceTimersByTimeAsync(0)
    await first

    const controller = new AbortController()
    const queued = fetchRandomCard('is:commander', controller.signal, onAttempt)
    const queuedRejection = expect(queued).rejects.toMatchObject({
      name: 'AbortError',
    })
    await vi.advanceTimersByTimeAsync(0)
    controller.abort()

    await queuedRejection
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(onAttempt).toHaveBeenCalledTimes(1)
  })

  it('does not start or charge an attempt when the draw deadline expires during pacing', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(createCardResponse('one')))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRandomCard } = await import('../../services/scryfall')
    const { createDrawWorkflowContext, DRAW_WORKFLOW_DEADLINE_MS } =
      await import('../../stores/drawWorkflow')
    const workflow = createDrawWorkflowContext('deadline', {})

    await vi.advanceTimersByTimeAsync(DRAW_WORKFLOW_DEADLINE_MS - 149)
    const first = fetchRandomCard('first')
    await vi.advanceTimersByTimeAsync(0)
    await first
    const queued = fetchRandomCard('second', workflow.signal, workflow.consumeCalls)
    const rejection = expect(queued).rejects.toMatchObject({ name: 'AbortError' })
    await vi.advanceTimersByTimeAsync(149)
    await rejection

    expect(workflow.stopReason).toBe('timeout')
    expect(workflow.callsUsed).toBe(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    workflow.finish()
  })

  it('rejects an aborted request immediately while an earlier request is in flight', async () => {
    let resolveFirst: ((response: Response) => void) | undefined
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFirst = resolve
        })
    )
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRandomCard } = await import('../../services/scryfall')

    const first = fetchRandomCard('is:commander')
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const controller = new AbortController()
    const queued = fetchRandomCard('is:commander', controller.signal)
    const queuedRejection = expect(queued).rejects.toMatchObject({
      name: 'AbortError',
    })
    controller.abort()
    await queuedRejection

    resolveFirst?.(createCardResponse('one'))
    await first
    await vi.runAllTimersAsync()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('serves a cached named card while live requests are cooling down', async () => {
    const cachedCard = createCardResponse('cached')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(cachedCard)
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Headers({ 'Retry-After': '60' }),
      } as Response)
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCardByExactName, fetchRandomCard } = await import(
      '../../services/scryfall'
    )
    const cache = { enabled: true, ttlMs: 60_000, maxEntries: 10 }

    const first = fetchCardByExactName('Cached Card', undefined, cache)
    await vi.advanceTimersByTimeAsync(0)
    await expect(first).resolves.toMatchObject({ id: 'cached' })

    const limited = fetchRandomCard('is:commander')
    const limitedRejection = expect(limited).rejects.toThrow(/rate-limiting/i)
    await vi.advanceTimersByTimeAsync(150)
    await limitedRejection

    await expect(
      fetchCardByExactName('Cached Card', undefined, cache)
    ).resolves.toMatchObject({ id: 'cached' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('throws validation error when cache is empty and response is malformed', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ id: 'missing-required-fields' }),
      } as Response)
    )
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRandomCard } = await import('../../services/scryfall')

    const draw = fetchRandomCard(
      'is:commander',
      undefined,
      undefined,
      'draw-operation'
    )
    const rejection = expect(draw).rejects.toMatchObject({
      name: 'RuntimeDataError',
      type: 'validation',
      source: 'scryfall',
      operationId: 'draw-operation',
      requestId: expect.any(String),
    })
    await vi.advanceTimersByTimeAsync(0)
    await rejection
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('uses a validated stale card after a malformed response and refreshes it', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(createCardResponse('stale'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ id: 'invalid' }),
      } as Response)
      .mockResolvedValueOnce(createCardResponse('refreshed'))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCardByExactName } = await import('../../services/scryfall')
    const cache = { enabled: true, ttlMs: 1_000, maxEntries: 10 }
    const onAttempt = vi.fn()

    const first = fetchCardByExactName('Card', undefined, cache, undefined, onAttempt)
    await vi.advanceTimersByTimeAsync(0)
    await expect(first).resolves.toMatchObject({ id: 'stale' })

    await vi.advanceTimersByTimeAsync(1_000)
    const fallback = fetchCardByExactName('Card', undefined, cache, undefined, onAttempt)
    await vi.advanceTimersByTimeAsync(0)
    await expect(fallback).resolves.toMatchObject({ id: 'stale' })
    await vi.advanceTimersByTimeAsync(150)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    await expect(fetchCardByExactName('Card', undefined, cache, undefined, onAttempt))
      .resolves.toMatchObject({ id: 'refreshed' })
    expect(onAttempt).toHaveBeenCalledTimes(2)
  })

  it('does not use a malformed stale card as fallback', async () => {
    const { setCachedValue } = await import('../../lib/cache')
    const cache = { enabled: true, ttlMs: 1_000, maxEntries: 10, key: 'stale-invalid' }
    await setCachedValue(cache.key, { id: 'invalid' }, cache.ttlMs, cache.maxEntries)
    await vi.advanceTimersByTimeAsync(1_000)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({ id: 'invalid' }),
    } as Response)))
    const { fetchCardByExactName } = await import('../../services/scryfall')
    const pending = fetchCardByExactName('Card', undefined, cache)
    const rejection = expect(pending).rejects.toMatchObject({
      type: 'validation',
      code: 'schema-mismatch',
      source: 'scryfall',
      requestId: expect.any(String),
      metadata: {
        source: 'scryfall',
        fieldPath: 'card.name',
        schema: 'expected a string',
      },
    })
    await vi.advanceTimersByTimeAsync(0)
    await rejection
  })

  it('uses validated stale data when fresh JSON cannot be parsed', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(createCardResponse('stale'))
      .mockResolvedValueOnce(new Response('invalid JSON', { status: 200 }))
      .mockResolvedValueOnce(createCardResponse('refreshed'))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCardByExactName } = await import('../../services/scryfall')
    const cache = { enabled: true, ttlMs: 1_000, maxEntries: 10 }

    const first = fetchCardByExactName('Card', undefined, cache)
    await vi.advanceTimersByTimeAsync(0)
    await first
    await vi.advanceTimersByTimeAsync(1_000)
    const fallback = fetchCardByExactName('Card', undefined, cache)
    await vi.advanceTimersByTimeAsync(0)
    await expect(fallback).resolves.toMatchObject({ id: 'stale' })
    await vi.advanceTimersByTimeAsync(150)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('paces background refresh retries without charging the originating operation', async () => {
    const starts: number[] = []
    const fetchMock = vi.fn(() => {
      starts.push(Date.now())
      if (starts.length === 2) {
        return Promise.resolve(new Response('invalid JSON', { status: 200 }))
      }
      if (starts.length === 3) {
        return Promise.resolve(new Response('', { status: 503 }))
      }
      return Promise.resolve(createCardResponse(starts.length === 1 ? 'stale' : 'refreshed'))
    })
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCardByExactName } = await import('../../services/scryfall')
    const cache = { enabled: true, ttlMs: 1_000, maxEntries: 10 }
    const onAttempt = vi.fn()

    const first = fetchCardByExactName('Card', undefined, cache, undefined, onAttempt)
    await vi.advanceTimersByTimeAsync(0)
    await first
    await vi.advanceTimersByTimeAsync(1_000)
    const fallback = fetchCardByExactName('Card', undefined, cache, undefined, onAttempt)
    await vi.advanceTimersByTimeAsync(0)
    await expect(fallback).resolves.toMatchObject({ id: 'stale' })
    await vi.advanceTimersByTimeAsync(300)

    expect(starts).toHaveLength(4)
    expect(starts[3]! - starts[2]!).toBeGreaterThanOrEqual(150)
    expect(onAttempt).toHaveBeenCalledTimes(2)
    await expect(fetchCardByExactName('Card', undefined, cache, undefined, onAttempt))
      .resolves.toMatchObject({ id: 'refreshed' })
    expect(onAttempt).toHaveBeenCalledTimes(2)
  })

  it('logs a failed background refresh without scheduling another refresh', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(createCardResponse('stale'))
      .mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ id: 'invalid' }),
      } as Response)
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCardByExactName } = await import('../../services/scryfall')
    const { getGlobalErrorLogger } = await import('../../lib/errorLogger')
    const cache = { enabled: true, ttlMs: 1_000, maxEntries: 10 }

    const first = fetchCardByExactName('Card', undefined, cache)
    await vi.advanceTimersByTimeAsync(0)
    await first
    await vi.advanceTimersByTimeAsync(1_000)
    const fallback = fetchCardByExactName('Card', undefined, cache)
    await vi.advanceTimersByTimeAsync(0)
    await expect(fallback).resolves.toMatchObject({ id: 'stale' })
    await vi.advanceTimersByTimeAsync(1_000)

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(getGlobalErrorLogger().getBuffer()).toEqual(
      expect.arrayContaining([expect.objectContaining({ source: 'scryfall-cache-refresh' })])
    )
  })

  it('does not repopulate the cache after it is cleared during a refresh', async () => {
    let finishRefresh: ((value: Response) => void) | undefined
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(createCardResponse('stale'))
      .mockResolvedValueOnce({
        ok: true, status: 200, headers: new Headers(),
        json: async () => ({ id: 'invalid' }),
      } as Response)
      .mockImplementationOnce(() => new Promise<Response>((resolve) => {
        finishRefresh = resolve
      }))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCardByExactName } = await import('../../services/scryfall')
    const { clearCache, getCachedValue } = await import('../../lib/cache')
    const cache = { enabled: true, ttlMs: 1_000, maxEntries: 10, key: 'named-card' }
    const first = fetchCardByExactName('Card', undefined, cache)
    await vi.advanceTimersByTimeAsync(0)
    await first
    await vi.advanceTimersByTimeAsync(1_000)
    const fallback = fetchCardByExactName('Card', undefined, cache)
    await vi.advanceTimersByTimeAsync(0)
    await fallback
    await vi.advanceTimersByTimeAsync(150)
    expect(finishRefresh).toBeDefined()

    await clearCache()
    finishRefresh?.(createCardResponse('refreshed'))
    await vi.advanceTimersByTimeAsync(0)
    expect(getCachedValue(cache.key)).toBeNull()
  })

  it('does not return stale data if the cache is cleared while fetching', async () => {
    let finishFetch: ((value: Response) => void) | undefined
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(createCardResponse('stale'))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => {
        finishFetch = resolve
      }))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCardByExactName } = await import('../../services/scryfall')
    const { clearCache } = await import('../../lib/cache')
    const cache = { enabled: true, ttlMs: 1_000, maxEntries: 10 }
    const first = fetchCardByExactName('Card', undefined, cache)
    await vi.advanceTimersByTimeAsync(0)
    await first
    await vi.advanceTimersByTimeAsync(1_000)
    const pending = fetchCardByExactName('Card', undefined, cache)
    const rejection = expect(pending).rejects.toMatchObject({ type: 'validation' })
    await vi.advanceTimersByTimeAsync(0)
    await clearCache()
    finishFetch?.({
      ok: true, status: 200, headers: new Headers(),
      json: async () => ({ id: 'invalid' }),
    } as Response)
    await rejection
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('rejects malformed ranked search envelopes without a follow-up request', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ data: 'not-an-array', total_cards: 10 }),
      } as Response)
    )
    vi.stubGlobal('fetch', fetchMock)
    const { fetchRankedRandomCard } = await import('../../services/scryfall')

    const draw = fetchRankedRandomCard('is:commander')
    const rejection = expect(draw).rejects.toMatchObject({ type: 'validation' })
    await vi.advanceTimersByTimeAsync(0)
    await rejection
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('evicts a malformed named-card cache entry and recovers from the network', async () => {
    const { setCachedValue } = await import('../../lib/cache')
    const cache = {
      enabled: true,
      ttlMs: 60_000,
      maxEntries: 10,
      key: 'named-card-fixture',
    }
    await setCachedValue(cache.key, { id: 'malformed' }, cache.ttlMs, cache.maxEntries)
    const fetchMock = vi.fn(() => Promise.resolve(createCardResponse('recovered')))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCardByExactName } = await import('../../services/scryfall')

    const request = fetchCardByExactName('Recovered', undefined, cache)
    await vi.advanceTimersByTimeAsync(0)

    await expect(request).resolves.toMatchObject({ id: 'recovered' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
