import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchThemePool, type ThemeEntry } from '../services/edhrecThemes'
import { type CacheOptions, HttpError } from '../services/http'
import { AppError } from '../lib/appError'
import { getGlobalErrorLogger } from '../lib/errorLogger'
import { sampleTheme, themeUrl } from '../lib/themes'
import type { ScryfallCard } from '../lib/scryfall'

export type ThemeTarget = {
  key: string
  name: string
  identifiers: string[]
  cards: Array<Pick<ScryfallCard, 'color_identity'>>
}
export type ThemeResult = ThemeEntry & { scope: 'global' | 'commander'; href: string | null }

const isMissing = (error: unknown) => error instanceof HttpError ? error.status === 404 : error instanceof AppError && error.metadata.status === 404

export const useThemeGeneratorStore = defineStore('theme-generator', () => {
  const target = ref<ThemeTarget | null>(null)
  const restricted = ref(false)
  const loading = ref(false)
  const error = ref('')
  const results = ref<Record<string, ThemeResult>>({})
  let controller: AbortController | undefined
  let request = 0

  const close = () => {
    request += 1
    controller?.abort()
    controller = undefined
    loading.value = false
    target.value = null
    error.value = ''
  }
  const open = (next: ThemeTarget) => {
    close()
    target.value = next
    restricted.value = false
  }
  const retainTargets = (keys: string[]) => {
    if (target.value && !keys.includes(target.value.key)) close()
    results.value = Object.fromEntries(Object.entries(results.value).filter(([key]) => keys.includes(key)))
  }
  const generate = async (cache?: CacheOptions) => {
    if (!target.value || loading.value) return
    const current = target.value
    const scope = restricted.value ? 'commander' : 'global'
    error.value = ''
    if (scope === 'commander' && !current.identifiers.length) {
      error.value = 'Associated themes are unavailable for this commander. Uncheck the limit to use all themes and tags.'
      return
    }
    loading.value = true
    controller = new AbortController()
    const signal = controller.signal
    const token = ++request
    try {
      let pool: ThemeEntry[] = []
      const identifiers = scope === 'global' ? [null] : current.identifiers
      for (const [index, identifier] of identifiers.entries()) {
        try {
          pool = await fetchThemePool(identifier, signal, cache)
          break
        } catch (caught) {
          if (!isMissing(caught) || index === identifiers.length - 1) throw caught
        }
      }
      if (token !== request || signal.aborted) return
      const selected = sampleTheme(pool)
      if (!selected) {
        error.value = scope === 'commander'
          ? 'No themes or tags are associated with this commander. Uncheck the limit to use all themes and tags.'
          : 'No themes or tags are available from EDHREC. Please try again.'
        return
      }
      results.value[current.key] = { ...selected, scope, href: themeUrl(selected.slug, current.cards) }
      close()
    } catch (caught) {
      if (token !== request || signal.aborted) return
      if (caught instanceof AppError) getGlobalErrorLogger().logError(caught, 'theme-generator')
      error.value = scope === 'commander' && isMissing(caught)
        ? 'Associated themes are unavailable for this commander. Uncheck the limit to use all themes and tags.'
        : 'EDHREC themes could not load. Please try again.'
    } finally {
      if (token === request) loading.value = false
    }
  }
  return { target, restricted, loading, error, results, open, close, generate, retainTargets }
})
