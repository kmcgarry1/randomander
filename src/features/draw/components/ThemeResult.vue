<script setup lang="ts">
import type { ThemeResult } from '../../../stores/themeGenerator'
import ExternalLinkHint from '../../../components/ExternalLinkHint.vue'
defineProps<{ result?: ThemeResult; showLinks: boolean }>()
</script>
<template>
  <div role="status" aria-live="polite" aria-atomic="true">
    <div v-if="result" class="mt-3 space-y-1 break-words text-base leading-6">
      <p><span class="font-semibold">Random theme: {{ result.label }}</span> · {{ result.scope === 'global' ? 'All themes and tags' : 'Commander themes and tags' }}</p>
      <a v-if="showLinks && result.href" :href="result.href" target="_blank" rel="noreferrer" class="m3-button m3-button--text max-w-full whitespace-normal">
        Explore {{ result.label }} in your commander's colours <ExternalLinkHint />
      </a>
      <p v-else-if="showLinks" class="text-[var(--md-sys-color-on-surface-variant)]">Colour-filtered EDHREC link unavailable.</p>
    </div>
  </div>
</template>
