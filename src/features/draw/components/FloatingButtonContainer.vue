<script setup lang="ts">
import ToastRegion from './ToastRegion.vue'
</script>
<template>
  <!-- Clear the mobile Randomize button and navigation, including device insets. -->
  <div class="pointer-events-none fixed inset-x-3 bottom-[calc(10rem+env(safe-area-inset-bottom))] z-30 flex flex-col items-center gap-3 sm:bottom-[calc(1rem+env(safe-area-inset-bottom))]" data-floating-actions>
    <div v-if="$slots.default" class="pointer-events-auto relative z-30 max-w-full"><slot /></div>
    <ToastRegion />
  </div>
</template>
