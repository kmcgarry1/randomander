import { createPinia, setActivePinia, disposePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from '../../composables/useToast'

describe('useToast', () => {
  let pinia: ReturnType<typeof createPinia>
  beforeEach(() => {
    vi.useFakeTimers()
    pinia = createPinia()
    setActivePinia(pinia)
  })
  afterEach(() => { disposePinia(pinia); vi.useRealTimers() })

  it('shares a queue across callers and dismisses each message after 3.5 seconds', () => {
    const first = useToast()
    const second = useToast()
    first.notify('Saved pull')
    vi.advanceTimersByTime(1000)
    second.notify('Downloaded image')
    expect(first.toasts.value.map(toast => toast.message)).toEqual(['Saved pull', 'Downloaded image'])
    vi.advanceTimersByTime(2500)
    expect(second.toasts.value.map(toast => toast.message)).toEqual(['Downloaded image'])
    vi.advanceTimersByTime(1000)
    expect(first.toasts.value).toEqual([])
  })

  it('supports dismissing repeated messages independently and cleans up timers', () => {
    const { notify, dismiss, toasts } = useToast()
    notify('Copied to clipboard')
    notify('Copied to clipboard')
    dismiss(toasts.value[0]!.id)
    expect(toasts.value).toHaveLength(1)
    disposePinia(pinia)
    expect(vi.getTimerCount()).toBe(0)
  })
})
