<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useToast } from '../../../composables/useToast'
import FloatingButtonContainer from './FloatingButtonContainer.vue'

/** Mount only for completed results; key by draw so pending captures cannot leak. */
const props = defineProps<{ target: HTMLElement | null; mode: string }>()
const { notify } = useToast()
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const busy = ref(false)
const preview = ref('')
const menuId = useId()
let png: Blob | undefined
let request = 0
let disposed = false
const mutations = new MutationObserver(() => { if (busy.value || preview.value) close(false) })
watch(() => props.target, target => {
  mutations.disconnect()
  if (target) mutations.observe(target, { childList: true, subtree: true, attributes: true, characterData: true })
}, { immediate: true })

function close(restore = true) {
  request++
  busy.value = false
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
  png = undefined
  if (restore) trigger.value?.focus({ preventScroll: true })
}
async function open() {
  if (preview.value) { close(); return }
  if (!props.target || busy.value) return
  const token = ++request
  busy.value = true
  try {
    // Neither the renderer nor its capture adapters are loaded on the draw path.
    const { captureResult } = await import('../lib/captureResult')
    const result = await captureResult(props.target)
    if (disposed || token !== request) return
    png = result.png
    preview.value = URL.createObjectURL(result.jpeg)
    await nextTick()
    panel.value?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus({ preventScroll: true })
  } catch (error) {
    if (!disposed && token === request) {
      notify(error instanceof Error ? error.message : 'Your image could not be prepared. Please try again.')
    }
  } finally {
    if (token === request) busy.value = false
  }
}
function download() {
  const anchor = document.createElement('a')
  anchor.href = preview.value
  anchor.download = `randomander-${props.mode}-${new Date().toISOString().slice(0, 10)}.jpg`
  anchor.click()
  notify('Download started')
}
async function copy() {
  if (!png || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    notify('Image copying is unavailable in this browser. Use Download instead.')
    return
  }
  try {
    // The preview has already encoded the image, preserving Safari's user gesture.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
    if (!disposed) notify('Copied to clipboard')
  } catch {
    if (!disposed) notify('Clipboard access was blocked. Use Download instead.')
  }
}
function navigate(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); close(); return }
  if (event.key === 'Tab') { close(); return }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const items = Array.from(panel.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])
  const index = items.indexOf(document.activeElement as HTMLButtonElement)
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
  items[next]?.focus({ preventScroll: true })
}
function outside(event: PointerEvent) {
  if (preview.value && event.target instanceof Node && !panel.value?.contains(event.target) && !trigger.value?.contains(event.target)) close(false)
}
const resize = () => close(false)
onMounted(() => { window.addEventListener('pointerdown', outside); window.addEventListener('resize', resize) })
onBeforeUnmount(() => {
  disposed = true
  mutations.disconnect()
  close(false)
  window.removeEventListener('pointerdown', outside)
  window.removeEventListener('resize', resize)
})
</script>

<template>
  <FloatingButtonContainer>
    <div v-if="preview" ref="panel" class="absolute bottom-full left-1/2 z-10 mb-3 w-72 max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] p-3 shadow-xl" @keydown="navigate">
      <img :src="preview" alt="Preview of your draw results" class="mx-auto max-h-[25dvh] w-full object-contain" />
      <div :id="menuId" role="menu" aria-label="Export results" class="mt-3 flex flex-wrap justify-center gap-2">
        <button type="button" role="menuitem" tabindex="-1" aria-label="Download" class="m3-button m3-button--tonal" @click="download">Download</button>
        <button type="button" role="menuitem" tabindex="-1" aria-label="Copy" class="m3-button m3-button--tonal" @click="copy">Copy</button>
      </div>
    </div>
    <button ref="trigger" type="button" aria-label="Share results" aria-haspopup="menu" :aria-expanded="Boolean(preview)" :aria-controls="preview ? menuId : undefined" :aria-busy="busy" :disabled="busy" class="m3-button m3-button--filled shadow-lg" @click="open" @keydown.down.prevent="open" @keydown.esc.prevent="close()">
      {{ busy ? 'Preparing image…' : 'Share results' }}
    </button>
  </FloatingButtonContainer>
</template>
