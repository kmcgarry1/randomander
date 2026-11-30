import { computed, onBeforeUnmount, watch, type Ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRandomanderStore } from '../../../stores/randomander'
import { useThemeGeneratorStore, type ThemeTarget } from '../../../stores/themeGenerator'
import { getCardSlug, isBackgroundCard, type ScryfallCard } from '../../../lib/scryfall'
import { getMetadataTargets } from '../../../stores/randomanderMetadata'

export function useThemeGenerator(revealed: Ref<boolean>) {
  const draw = useRandomanderStore()
  const themes = useThemeGeneratorStore()
  const { mode, cards, choices, isChoiceMode, isLoading, cacheSettings } = storeToRefs(draw)
  const { target, restricted, loading, error, results } = storeToRefs(themes)
  const groups = computed(() => isChoiceMode.value ? choices.value.map(choice => ({ id: choice.id, cards: choice.cards })) : [{ id: 'hero', cards: cards.value }])
  const targets = computed(() => groups.value.map(group => {
    if (mode.value === 'spark' || !group.cards.length || (group.cards.length === 1 && isBackgroundCard(group.cards[0]))) return null
    const key = JSON.stringify([mode.value, group.id, group.cards.map(card => [card.id, card.color_identity])])
    const identifiers = group.cards.length === 2
      ? [...getMetadataTargets([group.cards], {enabled:true,mode:mode.value,showTags:true,usePairTags:true}).values()].flat()
      : [getCardSlug(group.cards[0]!)].filter((slug): slug is string => Boolean(slug))
    return { key, name: group.cards.map(card => card.name).join(' + '), identifiers, cards: group.cards.map((card: ScryfallCard) => ({color_identity: card.color_identity?.slice()})) } satisfies ThemeTarget
  }))
  watch(targets, next => themes.retainTargets(next.flatMap(item => item ? [item.key] : [])), { immediate: true, flush: 'sync' })
  watch(isLoading, busy => { if (busy) themes.close() }, { flush: 'sync' })
  const available = (index: number) => Boolean(revealed.value && !isLoading.value && targets.value[index])
  const open = (index: number) => {
    const next = targets.value[index]
    if (available(index) && next) themes.open(next)
  }
  const result = (index: number) => {
    const next = targets.value[index]
    return next ? results.value[next.key] : undefined
  }
  const generate = () => themes.generate(cacheSettings.value.enabled ? {
    enabled: true, ttlMs: cacheSettings.value.ttlHours * 3600000, maxEntries: cacheSettings.value.maxEntries,
  } : undefined)
  // Follow-up partner actions add History entries too; only a new draw clears
  // all results. Unchanged comparison options keep their own theme.
  const unsubscribe = draw.$onAction(({ name, after }) => {
    if (name === 'randomize') after(success => { if (success) themes.retainTargets([]) })
  })
  onBeforeUnmount(() => { unsubscribe(); themes.close() })
  return { target, restricted, loading, error, available, open, result, generate, close: themes.close }
}
