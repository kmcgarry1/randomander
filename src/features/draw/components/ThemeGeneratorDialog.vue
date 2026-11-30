<script setup lang="ts">
import { ref, useId } from 'vue'
import { useModalFocus } from '../../../composables/useModalFocus'
defineProps<{ targetName: string; restricted: boolean; loading: boolean; error: string }>()
const emit = defineEmits<{
  'update:restricted': [value: boolean]
  generate: []
  cancel: []
}>()
const dialog = ref<HTMLElement | null>(null)
const titleId = useId()
const descriptionId = useId()
useModalFocus(dialog, () => emit('cancel'))
</script>

<template>
  <Teleport to="body">
    <div class="motion-overlay fixed inset-0 z-50 grid place-items-center bg-[var(--md-sys-color-scrim)]/50 px-4 py-6" @click.self="emit('cancel')">
      <section ref="dialog" role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="descriptionId" tabindex="-1"
        class="motion-modal max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-5 text-[var(--md-sys-color-on-surface)] shadow-lg sm:p-6">
        <h2 :id="titleId" class="text-xl font-bold">Generate a random theme</h2>
        <p class="mt-2 break-words font-semibold">{{ targetName }}</p>
        <p :id="descriptionId" class="mt-3 text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">This will generate from the entire list of EDHREC themes and tags. Would you like to limit it to just themes and tags associated with this commander?</p>
        <label class="mt-4 flex items-start gap-3 text-sm leading-6">
          <input type="checkbox" class="mt-1 h-4 w-4 shrink-0" :checked="restricted" :disabled="loading" @change="emit('update:restricted', ($event.target as HTMLInputElement).checked)" />
          <span>Limit to this commander's themes and tags</span>
        </label>
        <p v-if="loading" role="status" class="mt-4 text-sm">Loading EDHREC themes and tags…</p>
        <p v-if="error" role="alert" class="mt-4 text-sm text-[var(--md-sys-color-error)]">{{ error }}</p>
        <div class="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" class="m3-button m3-button--outlined !text-[var(--md-sys-color-on-surface)]" @click="emit('cancel')">Cancel</button>
          <button type="button" class="m3-button m3-button--filled" :disabled="loading" @click="emit('generate')">{{ loading ? 'Generating…' : error ? 'Try again' : 'Generate' }}</button>
        </div>
      </section>
    </div>
  </Teleport>
</template>
