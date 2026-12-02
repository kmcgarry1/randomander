import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ShareResultsButton from '../../features/draw/components/ShareResultsButton.vue'
import { captureResult } from '../../features/draw/lib/captureResult'
import { useToast } from '../../composables/useToast'

vi.mock('../../features/draw/lib/captureResult', () => ({ captureResult: vi.fn() }))
const jpeg = new Blob(['jpeg'], { type: 'image/jpeg' })
const png = new Blob(['png'], { type: 'image/png' })
const write = vi.fn()
beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(captureResult).mockReset().mockResolvedValue({ jpeg, png })
  write.mockReset().mockResolvedValue(undefined)
  vi.stubGlobal('ClipboardItem', class {
    data: Record<string, Blob>
    constructor(data: Record<string, Blob>) { this.data = data }
  })
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write } })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
const setup = (mode = 'commander') => render(ShareResultsButton, { props: { target: document.createElement('section'), mode } })

describe('ShareResultsButton', () => {
  it('previews before export, navigates the menu with arrows and restores focus on Escape', async () => {
    setup()
    const user = userEvent.setup()
    const trigger = screen.getByRole('button', { name: 'Share results' })
    await user.click(trigger)
    expect(await screen.findByRole('img', { name: 'Preview of your draw results' })).toBeVisible()
    const download = screen.getByRole('menuitem', { name: 'Download' })
    await waitFor(() => expect(download).toHaveFocus())
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(trigger).toHaveFocus()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it.each(['commander', 'choices'])('copies a PNG and keeps focus stable in %s mode', async mode => {
    setup(mode)
    await fireEvent.click(screen.getByRole('button', { name: 'Share results' }))
    const copy = await screen.findByRole('menuitem', { name: 'Copy' })
    copy.focus()
    await fireEvent.click(copy)
    expect(write).toHaveBeenCalledOnce()
    expect(write.mock.calls[0]![0][0].data['image/png']).toBe(png)
    expect(useToast().toasts.value.at(-1)?.message).toBe('Copied to clipboard')
    expect(copy).toHaveFocus()
  })

  it.each(['commander', 'choices'])('downloads a descriptively named JPEG in %s mode', async mode => {
    setup(mode)
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await fireEvent.click(screen.getByRole('button', { name: 'Share results' }))
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Download' }))
    expect(click).toHaveBeenCalledOnce()
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toMatch(new RegExp(`^randomander-${mode}-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.jpg$`))
    expect(useToast().toasts.value.at(-1)?.message).toBe('Download started')
  })

  describe.each(['commander', 'choices'])('%s feedback', mode => {
    it.each(['missing', 'denied'])('offers download when clipboard access is %s', async reason => {
      if (reason === 'missing') Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
      else write.mockRejectedValueOnce(new Error('Denied'))
      setup(mode)
      await fireEvent.click(screen.getByRole('button', { name: 'Share results' }))
      await fireEvent.click(await screen.findByRole('menuitem', { name: 'Copy' }))
      await waitFor(() => expect(useToast().toasts.value.at(-1)?.message).toMatch(/Download/))
      expect(screen.getByRole('menuitem', { name: 'Download' })).toBeEnabled()
    })

    it('reports capture failure and permits retry', async () => {
      vi.mocked(captureResult).mockRejectedValueOnce(new Error('Image export is unavailable in this browser.'))
      setup(mode)
      const trigger = screen.getByRole('button', { name: 'Share results' })
      await fireEvent.click(trigger)
      await waitFor(() => expect(useToast().toasts.value.at(-1)?.message).toMatch(/unavailable/))
      expect(trigger).toBeEnabled()
      await fireEvent.click(trigger)
      expect(await screen.findByRole('menu')).toBeVisible()
    })

  })

  it('closes on Tab and ignores an export that completes after unmount', async () => {
    const user = userEvent.setup()
    const view = setup()
    await user.click(screen.getByRole('button', { name: 'Share results' }))
    await screen.findByRole('menu')
    await user.keyboard('{Tab}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    view.unmount()
    let resolve!: (value: { jpeg: Blob; png: Blob }) => void
    vi.mocked(captureResult).mockImplementationOnce(() => new Promise(done => { resolve = done }))
    const pending = setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Share results' }))
    await waitFor(() => expect(resolve).toBeDefined())
    pending.unmount()
    const count = vi.mocked(URL.createObjectURL).mock.calls.length
    resolve({ jpeg, png })
    await Promise.resolve()
    expect(URL.createObjectURL).toHaveBeenCalledTimes(count)
  })
})
