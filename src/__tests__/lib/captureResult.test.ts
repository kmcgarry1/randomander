import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import html2canvas from 'html2canvas'
import { captureResult } from '../../features/draw/lib/captureResult'

vi.mock('html2canvas', () => ({ default: vi.fn() }))
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => callback(new Blob(['image'], { type })))
  vi.mocked(html2canvas).mockReset().mockResolvedValue(document.createElement('canvas'))
})
afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren() })

describe('captureResult', () => {
  it.each([1, 2, 3, 4])('captures the full result with %i cards and preserves viewport layout', async count => {
    const target = document.createElement('section')
    target.innerHTML = Array.from({ length: count }, (_, i) => `<article>Card ${i}${count % 2 === 0 ? '<span>Theme: Tokens</span>' : ''}</article>`).join('')
    document.body.append(target)
    const result = await captureResult(target)
    expect(html2canvas).toHaveBeenCalledWith(target, expect.objectContaining({ scale: 1, useCORS: true, windowWidth: window.innerWidth }))
    expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.85)
    expect(result.jpeg.type).toBe('image/jpeg')
    expect(result.png.type).toBe('image/png')
  })
  it('explains unavailable canvas support before attempting capture', async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
    await expect(captureResult(document.body)).rejects.toThrow(/unavailable in this browser/)
    expect(html2canvas).not.toHaveBeenCalled()
  })
  it('reports failed encoding rather than producing an invalid download', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(callback => callback(null))
    await expect(captureResult(document.body)).rejects.toThrow(/could not be prepared/)
  })
  it('rejects a stale result that was removed while preparing capture', async () => {
    await expect(captureResult(document.createElement('section'))).rejects.toThrow(/draw changed/)
  })
})
