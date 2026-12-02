import { describe, expect, it } from 'vitest'
import { buildExportLayout } from '../../features/draw/lib/buildExportLayout'

const source = (count: number, choices = false, theme = true) => {
  const result = document.createElement('div')
  result.innerHTML = `<section data-export-title="${choices ? 'Compare commanders' : 'Partner pair'}">${Array.from({ length: choices ? count : 1 }, (_, group) => `
    <article data-export-group ${choices ? `data-export-label="Option ${group + 1}"` : ''}>
      <h3>Repeated card name</h3><span>White, green</span><p>Legendary Creature</p><p>$12.00</p>
      ${Array.from({ length: choices ? 1 : count }, (_, index) => `<img data-export-art src="https://example.test/card-${group}-${index}.jpg" alt="Card ${group}-${index}"><img hidden src="https://example.test/hidden-back.jpg">`).join('')}
      <button>Card text</button><button>Generate random theme</button><a href="https://example.test">Scryfall</a>
      ${theme ? '<span data-export-theme>Random theme: Tokens</span>' : ''}
    </article>`).join('')}</section>`
  return result
}

describe('clean result export composition', () => {
  it.each([1, 2, 3])('retains %i full card images and themes without redundant UI', count => {
    const live = source(count)
    const original = live.innerHTML
    const clone = live.cloneNode(true) as HTMLElement
    buildExportLayout(clone)
    expect(clone.querySelectorAll('img')).toHaveLength(count)
    expect(clone.textContent).toContain('Random theme: Tokens')
    expect(clone.textContent).toContain('Partner pair')
    expect(clone.querySelector('button, a, details')).toBeNull()
    for (const text of ['Repeated card name', 'White, green', 'Legendary Creature', '$12.00', 'Card text', 'Generate random theme']) expect(clone.textContent).not.toContain(text)
    expect(live.innerHTML).toBe(original)
    expect(clone.querySelector('img')?.className).toContain('object-contain')
  })
  it('keeps all choice labels and image order without inventing themes', () => {
    const clone = source(4, true, false)
    buildExportLayout(clone)
    expect(Array.from(clone.querySelectorAll('img')).map(img => img.alt)).toEqual(['Card 0-0', 'Card 1-0', 'Card 2-0', 'Card 3-0'])
    expect(clone.querySelectorAll('[data-export-option]')).toHaveLength(4)
    for (let index = 1; index <= 4; index++) expect(clone.textContent).toContain(`Option ${index}`)
    expect(clone.textContent).not.toContain('Random theme')
  })
  it('uses the currently displayed card face rather than its hidden alternate', () => {
    const clone = source(1)
    clone.querySelector('img')!.src = 'https://example.test/selected-back.jpg'
    buildExportLayout(clone)
    expect(clone.querySelector('img')!.src).toBe('https://example.test/selected-back.jpg')
    expect(clone.querySelectorAll('img')).toHaveLength(1)
  })
  it('rejects missing artwork instead of producing an incomplete image', () => {
    const clone = source(1)
    clone.querySelector('[data-export-art]')!.removeAttribute('src')
    expect(() => buildExportLayout(clone)).toThrow(/artwork/i)
  })
})
