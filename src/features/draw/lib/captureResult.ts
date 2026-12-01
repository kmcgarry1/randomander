import html2canvas from 'html2canvas'

const unavailable = 'Image export is unavailable in this browser. Try a newer browser or take a screenshot.'
const failed = 'Your image could not be prepared. Please try again.'

function encode(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob?.size && blob.type === type ? resolve(blob) : reject(new Error(failed)), type, quality))
}

async function inlineImage(src: string): Promise<string> {
  const response = await fetch(src, { mode: 'cors', signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error('Artwork unavailable')
  let blob = await response.blob()
  if (blob.type.includes('svg')) {
    const svg = new DOMParser().parseFromString(await blob.text(), 'image/svg+xml').documentElement
    const bounds = svg.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number)
    if (bounds?.length === 4) {
      svg.setAttribute('width', String(bounds[2]))
      svg.setAttribute('height', String(bounds[3]))
      blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
    }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

// html2canvas 1.x cannot parse Tailwind 4's modern color functions. Resolve
// those through the browser's canvas color parser on the clone, preserving RGB
// appearance without replacing the application's theme tokens or live styles.
function normalizeColors(document: Document) {
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error(unavailable)
  const colors = new Map<string, string>()
  const rgb = (color: string) => {
    if (colors.has(color)) return colors.get(color)!
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = color
    context.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data
    const result = `rgba(${r},${g},${b},${a! / 255})`
    colors.set(color, result)
    return result
  }
  const normalize = (value: string) => {
    const modern = /(?:oklch|oklab|lch|lab|color(?:-mix)?)\(/g
    let match: RegExpExecArray | null
    while ((match = modern.exec(value))) {
      let end = modern.lastIndex
      let depth = 1
      while (depth && end < value.length) {
        if (value[end] === '(') depth++
        if (value[end] === ')') depth--
        end++
      }
      value = value.slice(0, match.index) + rgb(value.slice(match.index, end)) + value.slice(end)
      modern.lastIndex = 0
    }
    return value
  }
  for (const element of document.querySelectorAll<HTMLElement>('*')) {
    const style = document.defaultView!.getComputedStyle(element)
    for (const property of ['color', 'background-color', 'background-image', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'text-decoration-color', 'box-shadow']) {
      const value = style.getPropertyValue(property)
      const normalized = normalize(value)
      if (value !== normalized) element.style.setProperty(property, normalized, 'important')
    }
  }
}

/** Capture the entire HeroStage/ChoiceOptionsSection at its existing width.
 * Keeping the viewport and scroll size preserves mobile columns and tall grids.
 * Only the clone is adjusted; capture never moves or restyles the user's draw.
 */
export async function captureResult(target: HTMLElement): Promise<{ jpeg: Blob; png: Blob }> {
  if (!document.createElement('canvas').getContext('2d') || !HTMLCanvasElement.prototype.toBlob) throw new Error(unavailable)
  const images = Array.from(target.querySelectorAll('img')).filter(img => img.getBoundingClientRect().width > 0)
  const sources = new Map<string, string>()
  try {
    await Promise.all([...new Set(images.map(img => img.currentSrc || img.src))].map(async src => sources.set(src, await inlineImage(src))))
  } catch {
    throw new Error('Card artwork could not load for export. Please try again.')
  }
  await document.fonts?.ready
  if (!target.isConnected) throw new Error('The draw changed. Share the new result instead.')
  const bounds = target.getBoundingClientRect()
  try {
    const canvas = await html2canvas(target, {
      scale: 1,
      width: Math.ceil(bounds.width),
      useCORS: true,
      logging: false,
      backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-surface-container-lowest').trim(),
      windowWidth: window.innerWidth,
      windowHeight: window.innerHeight,
      onclone: async (clone, result) => {
        // The clone's iframe may not reserve the platform scrollbar width.
        // Pin only the result width so its wrapping matches the live result.
        result.style.width = `${bounds.width}px`
        normalizeColors(clone)
        // Backfaces/transforms are animation machinery, not part of a static pull.
        result.querySelectorAll<HTMLElement>('.prestige-card__back, .prestige-card__flash').forEach(el => { el.style.display = 'none' })
        result.querySelectorAll<HTMLElement>('.prestige-card, .prestige-card__inner, .prestige-card__front').forEach(el => { el.style.transform = 'none'; el.style.animation = 'none' })
        await Promise.all(Array.from(result.querySelectorAll('img')).map(async img => {
          const src = sources.get(img.currentSrc || img.src)
          if (src) { img.loading = 'eager'; img.srcset = ''; img.src = src; await img.decode() }
        }))
      },
    })
    const [jpeg, png] = await Promise.all([encode(canvas, 'image/jpeg', 0.85), encode(canvas, 'image/png')])
    return { jpeg, png }
  } catch (cause) {
    throw new Error(failed, { cause })
  }
}
