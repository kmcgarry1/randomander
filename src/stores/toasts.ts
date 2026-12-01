import { defineStore } from 'pinia'
import { onScopeDispose, ref } from 'vue'

export const useToastStore = defineStore('toasts', () => {
  const toasts = ref<Array<{ id: number; message: string }>>([])
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  let nextId = 0
  function dismiss(id: number) {
    clearTimeout(timers.get(id))
    timers.delete(id)
    toasts.value = toasts.value.filter(toast => toast.id !== id)
  }
  function notify(message: string) {
    const id = ++nextId
    toasts.value.push({ id, message })
    timers.set(id, setTimeout(() => dismiss(id), 3500))
  }
  onScopeDispose(() => { timers.forEach(clearTimeout); timers.clear() })
  return { toasts, notify, dismiss }
})
