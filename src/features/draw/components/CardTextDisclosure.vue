<script setup lang="ts">
import { ref } from 'vue'
import type { ScryfallCard } from '../../../lib/scryfall'
import CardRulesText from './CardRulesText.vue'

defineProps<{ card: ScryfallCard }>()
const open = ref(false)
</script>

<template>
  <details @toggle="open = ($event.target as HTMLDetailsElement).open" class="w-full min-w-0 text-left">
    <summary
      class="min-h-11 min-w-11 cursor-pointer rounded border border-[var(--md-sys-color-outline)] px-3 py-3 text-sm font-semibold text-[var(--md-sys-color-on-surface)]"
      :aria-label="`Card text for ${card.name}`"
    >Card text</summary>
    <CardRulesText v-if="open" class="mt-2" :card="card" />
  </details>
</template>
