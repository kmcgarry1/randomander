<script setup lang="ts">
import type { ThemeResult } from '../../../stores/themeGenerator'
import ExternalLinkHint from '../../../components/ExternalLinkHint.vue'
defineProps<{ result?: ThemeResult; showLinks: boolean }>()
</script>
<template>
  <div role="status" aria-live="polite" aria-atomic="true">
    <div v-if="result" class="mt-3 space-y-1 break-words text-base leading-6">
      <p class="flex flex-wrap items-center justify-center gap-2">
        <span data-export-theme class="max-w-full rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)] [overflow-wrap:anywhere]">Random theme: {{ result.label }}</span>
        <span class="text-sm">{{ result.scope === 'global' ? 'All themes and tags' : 'Commander themes and tags' }}</span>
      </p>
      <a v-if="showLinks && result.href" :href="result.href" target="_blank" rel="noreferrer" class="m3-button m3-button--text max-w-full whitespace-normal">
        Explore {{ result.label }} in your commander's colours <ExternalLinkHint />
      </a>
      <p v-else-if="showLinks" class="text-[var(--md-sys-color-on-surface-variant)]">Colour-filtered EDHREC link unavailable.</p>
    </div>
  </div>
</template>
