import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { fetchJson } from '../../services/http'
import { fetchThemePool } from '../../services/edhrecThemes'
import { clearCache, getCachedValue, setCachedValue } from '../../lib/cache'
import catalogue from '../fixtures/edhrecThemes/catalogue.json'
vi.mock('../../services/http', () => ({ fetchJson: vi.fn() }))
const cache = { enabled: true, ttlMs: 60000, maxEntries: 20 }
const key = 'edhrec-themes:v1:global'
beforeEach(async () => { await clearCache(); vi.mocked(fetchJson).mockReset().mockResolvedValue(catalogue) })
afterEach(()=>vi.useRealTimers())
describe('theme pool cache and cancellation', () => {
 it('caches normalized pools separately from metadata', async () => {
  const pool = await fetchThemePool(null, undefined, cache)
  await expect(fetchThemePool(null, undefined, cache)).resolves.toEqual(pool)
  expect(fetchJson).toHaveBeenCalledTimes(1)
  expect(getCachedValue(key)).toEqual(pool)
 })
 it('honors disabled caching', async () => {
  await fetchThemePool(null, undefined, {...cache,enabled:false})
  await fetchThemePool(null, undefined, {...cache,enabled:false})
  expect(fetchJson).toHaveBeenCalledTimes(2)
  expect(getCachedValue(key)).toBeNull()
 })
 it('refetches invalid and expired entries', async () => {
  await setCachedValue(key, [{bad:true}], 60000, 20)
  await fetchThemePool(null, undefined, cache)
  await setCachedValue(key, [], -1, 20)
  await fetchThemePool(null, undefined, cache)
  expect(fetchJson).toHaveBeenCalledTimes(2)
 })
 it('does not repopulate cache after clear during a request', async () => {
  let finish!: (value:unknown)=>void
  vi.mocked(fetchJson).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}))
  const pending=fetchThemePool(null, undefined, cache)
  await clearCache(); finish(catalogue); await pending
  expect(getCachedValue(key)).toBeNull()
 })
 it('rejects cancellation even on cache hit and ignores late replies', async () => {
  const controller=new AbortController()
  await fetchThemePool(null, undefined, cache)
  controller.abort()
  await expect(fetchThemePool(null,controller.signal,cache)).rejects.toMatchObject({name:'AbortError'})
  await clearCache()
  const late=new AbortController()
  vi.mocked(fetchJson).mockImplementationOnce(async()=>{late.abort();return catalogue})
  await expect(fetchThemePool(null,late.signal,cache)).rejects.toMatchObject({name:'AbortError'})
  expect(getCachedValue(key)).toBeNull()
 })
 it('does not cache failed requests', async () => {
  vi.mocked(fetchJson).mockRejectedValueOnce(new Error('offline'))
  await expect(fetchThemePool(null,undefined,cache)).rejects.toThrow('offline')
  expect(getCachedValue(key)).toBeNull()
 })
})
