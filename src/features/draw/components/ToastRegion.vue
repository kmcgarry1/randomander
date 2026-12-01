<script setup lang="ts">
import { useToast } from '../../../composables/useToast'
const { toasts } = useToast()
</script>
<template>
  <div role="status" aria-live="polite" aria-relevant="additions" aria-label="Notifications"
    class="relative z-20 mx-auto flex max-h-40 w-full max-w-md flex-col gap-2 overflow-y-auto empty:hidden">
    <p v-for="toast in toasts" :key="toast.id" class="rounded-2xl bg-[var(--md-sys-color-inverse-surface)] px-4 py-3 text-center text-sm text-[var(--md-sys-color-inverse-on-surface)] shadow-lg break-words">{{ toast.message }}</p>
  </div>
</template>
