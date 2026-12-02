/** Build only in html2canvas's cloned document: the live result remains unchanged. */
export function buildExportLayout(result: HTMLElement) {
  const document = result.ownerDocument
  const element = (tag: string, classes: string, text?: string) => {
    const node = document.createElement(tag)
    node.className = classes
    if (text) node.textContent = text
    return node
  }
  const groups = Array.from(result.querySelectorAll<HTMLElement>('[data-export-group]'))
  if (!groups.length) throw new Error('No card artwork is available for export.')
  const title = result.querySelector<HTMLElement>('[data-export-title]')?.dataset.exportTitle ?? 'Your draw'
  const layout = element('section', 'bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-[var(--md-sys-color-on-surface)] sm:p-6')
  const header = element('header', 'mb-5 text-center')
  header.append(element('p', 'm3-label', 'Randomander'), element('h2', 'mt-1 text-xl font-semibold', title))
  layout.append(header)
  const grid = element('div', groups.length > 1 ? 'grid items-start gap-5 lg:grid-cols-2' : 'grid gap-4')
  for (const group of groups) {
    const images = Array.from(group.querySelectorAll<HTMLImageElement>('[data-export-art]'))
    if (!images.length || images.some(image => !image.getAttribute('src'))) throw new Error('Card artwork is unavailable for export.')
    const option = element('article', 'min-w-0')
    option.setAttribute('data-export-option', '')
    if (group.dataset.exportLabel) option.append(element('p', 'mb-3 text-center text-sm font-semibold', group.dataset.exportLabel))
    const cards = element('div', images.length === 1
      ? 'mx-auto grid max-w-sm gap-3'
      : images.length === 2 ? 'grid items-start gap-3 sm:grid-cols-2' : 'grid items-start gap-3 sm:grid-cols-3')
    for (const image of images) {
      const artwork = document.createElement('img')
      artwork.src = image.currentSrc || image.src
      artwork.alt = image.alt
      artwork.className = 'block h-auto w-full rounded-xl object-contain'
      cards.append(artwork)
    }
    option.append(cards)
    for (const badge of group.querySelectorAll('[data-export-theme]')) {
      option.append(element('p', 'mt-3 rounded-xl bg-[var(--md-sys-color-secondary-container)] px-3 py-2 text-center text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)] [overflow-wrap:anywhere]', badge.textContent?.trim()))
    }
    grid.append(option)
  }
  layout.append(grid)
  result.replaceChildren(layout)
}
