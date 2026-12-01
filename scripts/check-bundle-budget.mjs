import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST_ASSETS = resolve(process.cwd(), 'dist/assets')
const KIB = 1_024

// The export allowance is separately capped and must never join initial loading.
// Approved for enhance-draw-results-ux; see docs/testing.md for measurements.
const BUDGETS = Object.freeze({
  applicationJavaScriptGzip: 100 * KIB,
  exportJavaScriptGzip: 50 * KIB,
  largestJavaScriptChunkGzip: 85 * KIB,
  totalCssGzip: 20 * KIB,
})

const formatKib = (bytes) => `${(bytes / KIB).toFixed(2)} KiB`

let filenames
try {
  filenames = readdirSync(DIST_ASSETS)
} catch (error) {
  throw new Error(
    `Bundle assets are unavailable at ${DIST_ASSETS}; run the production build first.`,
    { cause: error },
  )
}

const assets = filenames
  .filter((filename) => /\.(?:js|css)$/.test(filename))
  .map((filename) => {
    const body = readFileSync(resolve(DIST_ASSETS, filename))
    return {
      filename,
      type: filename.endsWith('.js') ? 'javascript' : 'css',
      rawBytes: body.byteLength,
      gzipBytes: gzipSync(body, { level: 9 }).byteLength,
    }
  })

const javascript = assets.filter((asset) => asset.type === 'javascript')
const manifest = JSON.parse(readFileSync(resolve(process.cwd(), 'dist/.vite/manifest.json'), 'utf8'))
const exportKey = 'src/features/draw/lib/captureResult.ts'
const exportEntry = manifest[exportKey]
if (!exportEntry?.isDynamicEntry) throw new Error('Result export must remain a dynamic entry.')
const initialKeys = new Set()
function visit(key) {
  if (initialKeys.has(key)) return
  initialKeys.add(key)
  for (const dependency of manifest[key]?.imports ?? []) visit(dependency)
}
for (const [key, entry] of Object.entries(manifest)) if (entry.isEntry) visit(key)
if (initialKeys.has(exportKey)) throw new Error('Result export must not load with the initial application.')
const exportAssets = javascript.filter(asset => `assets/${asset.filename}` === exportEntry.file)
if (exportAssets.length !== 1) throw new Error('Expected one independently budgeted result export chunk.')
const applicationAssets = javascript.filter(asset => !exportAssets.includes(asset))
const css = assets.filter((asset) => asset.type === 'css')
if (javascript.length === 0 || css.length === 0) {
  throw new Error('The production bundle must contain JavaScript and CSS assets.')
}

const sumGzip = (items) =>
  items.reduce((total, asset) => total + asset.gzipBytes, 0)
const totalJavaScriptGzip = sumGzip(javascript)
const applicationJavaScriptGzip = sumGzip(applicationAssets)
const exportJavaScriptGzip = sumGzip(exportAssets)
const totalCssGzip = sumGzip(css)
const largestJavaScriptChunk = javascript.reduce((largest, asset) =>
  asset.gzipBytes > largest.gzipBytes ? asset : largest,
)

const failures = []
if (applicationJavaScriptGzip > BUDGETS.applicationJavaScriptGzip) {
  failures.push(
    `application JavaScript ${formatKib(applicationJavaScriptGzip)} exceeds ${formatKib(BUDGETS.applicationJavaScriptGzip)}`,
  )
}
if (exportJavaScriptGzip > BUDGETS.exportJavaScriptGzip) {
  failures.push(`export JavaScript ${formatKib(exportJavaScriptGzip)} exceeds ${formatKib(BUDGETS.exportJavaScriptGzip)}`)
}
if (
  largestJavaScriptChunk.gzipBytes >
  BUDGETS.largestJavaScriptChunkGzip
) {
  failures.push(
    `${largestJavaScriptChunk.filename} ${formatKib(largestJavaScriptChunk.gzipBytes)} exceeds the largest-chunk budget ${formatKib(BUDGETS.largestJavaScriptChunkGzip)}`,
  )
}
if (totalCssGzip > BUDGETS.totalCssGzip) {
  failures.push(
    `total CSS ${formatKib(totalCssGzip)} exceeds ${formatKib(BUDGETS.totalCssGzip)}`,
  )
}

process.stdout.write(
  [
    `Bundle budget: ${javascript.length} JS chunk(s), ${formatKib(totalJavaScriptGzip)} gzip total`,
    `Application: ${formatKib(applicationJavaScriptGzip)}; on-demand export: ${formatKib(exportJavaScriptGzip)}`,
    `Largest JS chunk: ${largestJavaScriptChunk.filename} (${formatKib(largestJavaScriptChunk.gzipBytes)} gzip)`,
    `CSS: ${css.length} asset(s), ${formatKib(totalCssGzip)} gzip total`,
  ].join('\n') + '\n',
)

if (failures.length > 0) {
  throw new Error(`Bundle budget failed: ${failures.join('; ')}.`)
}

