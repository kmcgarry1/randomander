import { describe, expect, it } from 'vitest'
import { DEFAULT_OPTIONS, decodePersistedState, projectPersistedState } from '../../stores/randomanderPersistence'
import { decodeRecoveryOperation } from '../../stores/recoveryRecord'

const record = (options: unknown) => ({ id: 'existing', createdAt: '2026-08-03T12:00:00.000Z', mode: 'commander', options, cards: [{ id: 'card', name: 'Existing card', scryfall_uri: 'https://scryfall.com/card/test/card' }] })

describe('Universes Beyond preference compatibility', () => {
  it.each([true, false, undefined, 'invalid', null])('decodes and projects preferences and collections with %s', (value) => {
    const options = { ...DEFAULT_OPTIONS, excludeUniversesBeyond: value }
    const decoded = decodePersistedState({ version: 2, options, history: [record(options)], saved: [record(options)] })
    expect(decoded.ok).toBe(true)
    const expected = value === true
    expect(decoded.value.options).toHaveProperty('excludeUniversesBeyond', expected)
    expect(decoded.value.history).toHaveLength(1)
    expect(decoded.value.saved).toHaveLength(1)
    const roundtrip = decodePersistedState(projectPersistedState(decoded.value))
    for (const state of [decoded.value, roundtrip.value]) {
      expect(state.options).toHaveProperty('excludeUniversesBeyond', expected)
      expect(state.history[0]?.options).toHaveProperty('excludeUniversesBeyond', expected)
      expect(state.saved[0]?.options).toHaveProperty('excludeUniversesBeyond', expected)
    }
  })

  it.each([true, false, undefined])('preserves recovery with optional value %s', (value) => {
    const options = { ...DEFAULT_OPTIONS, excludeUniversesBeyond: value }
    const decoded = decodeRecoveryOperation({ kind: 'draw', mode: 'commander', options })
    expect(decoded).toMatchObject({ options: { excludeUniversesBeyond: value ?? false } })
    expect(options.excludeUniversesBeyond).toBe(value)
  })

  it.each(['invalid', null, 1])('rejects malformed recovery value %s', (value) => {
    expect(decodeRecoveryOperation({ kind: 'draw', mode: 'commander', options: { ...DEFAULT_OPTIONS, excludeUniversesBeyond: value } })).toBeNull()
  })

  it('defaults off', () => {
    expect(decodePersistedState(null).value.options).toHaveProperty('excludeUniversesBeyond', false)
  })
})
