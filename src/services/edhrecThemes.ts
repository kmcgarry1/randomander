import { fetchJson, type CacheOptions } from './http'
import { getCachedValue, setCachedValue, getCacheGeneration } from '../lib/cache'
import { isRecord, RuntimeDataError } from '../lib/runtimeValidation'
import { isValidEdhrecIdentifier } from '../lib/scryfall'

export type ThemeEntry = { label: string; slug: string }
const invalid = (path: string): never => { throw new RuntimeDataError('edhrec', path, 'expected a complete valid theme list') }
const distinct = (entries: ThemeEntry[]) => [...new Map(entries.map(entry => [entry.slug, entry])).values()]
const entry = (label: unknown, slug: unknown): ThemeEntry => {
  if (typeof label !== 'string' || !label.trim() || !isValidEdhrecIdentifier(slug)) return invalid('themes.entry')
  return { label: label.trim(), slug }
}

// /pages/tags.json uses illustrative card slugs: only cardviews[].url identifies
// the tag. Themes are already part of this catalogue. Keep this full pool
// independent of edhrec.ts's deliberately four-entry metadata badges.
export const decodeThemeCatalogue = (value: unknown): ThemeEntry[] => {
  if (!isRecord(value) || !isRecord(value.container) || !isRecord(value.container.json_dict)) return invalid('themes.catalogue')
  const lists = value.container.json_dict.cardlists
  if (!Array.isArray(lists) || !lists.length) return invalid('themes.cardlists')
  return distinct(lists.flatMap(list => {
    if (!isRecord(list) || !Array.isArray(list.cardviews)) return invalid('themes.cardviews')
    return list.cardviews.map(item => {
      if (!isRecord(item) || typeof item.url !== 'string') return invalid('themes.url')
      const match = /^\/tags\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(item.url)
      return entry(item.name, match?.[1])
    })
  }))
}

// Commander panels can include the full taxonomy: a positive count establishes
// association. Source/fixture notes: src/__tests__/fixtures/edhrecThemes/README.md.
export const decodeCommanderThemes = (value: unknown): ThemeEntry[] => {
  if (!isRecord(value) || !isRecord(value.panels) || !Array.isArray(value.panels.taglinks)) return invalid('themes.taglinks')
  return distinct(value.panels.taglinks.flatMap(tag => {
    if (!isRecord(tag) || typeof tag.count !== 'number' || !Number.isInteger(tag.count) || tag.count < 0) return invalid('themes.count')
    const decoded = entry(tag.value, tag.slug)
    return tag.count > 0 ? [decoded] : []
  }))
}

export const fetchThemePool = async (commander: string | null, signal?: AbortSignal, cache?: CacheOptions): Promise<ThemeEntry[]> => {
  if (commander !== null && !isValidEdhrecIdentifier(commander)) return invalid('themes.commander')
  signal?.throwIfAborted()
  const key = `edhrec-themes:v1:${commander === null ? 'global' : `commander:${commander}`}`
  const generation = getCacheGeneration()
  if (cache?.enabled) {
    const cached = getCachedValue(key, decodeThemePool)
    if (cached !== null) return cached
  }
  const path = commander === null ? 'tags' : `commanders/${commander}`
  const raw = await fetchJson<unknown>(`https://json.edhrec.com/pages/${path}.json`, { signal })
  signal?.throwIfAborted()
  const pool = commander === null ? decodeThemeCatalogue(raw) : decodeCommanderThemes(raw)
  if (cache?.enabled && generation === getCacheGeneration()) {
    await setCachedValue(key, pool, cache.ttlMs, cache.maxEntries)
  }
  signal?.throwIfAborted()
  return pool
}

export const decodeThemePool = (value: unknown): ThemeEntry[] => {
  if (!Array.isArray(value)) return invalid('themes.cache')
  return distinct(value.map(item => isRecord(item) ? entry(item.label, item.slug) : invalid('themes.cache.entry')))
}
