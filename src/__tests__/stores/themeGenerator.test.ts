import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useThemeGeneratorStore, type ThemeTarget } from '../../stores/themeGenerator'
import { HttpError } from '../../services/http'
import { fetchThemePool } from '../../services/edhrecThemes'
vi.mock('../../services/edhrecThemes',()=>({fetchThemePool:vi.fn()}))
const pool=[{label:'Tokens',slug:'tokens'}]
const target: ThemeTarget={key:'option-1',name:'Commander',identifiers:['commander'],cards:[{color_identity:['W','B']}]}
beforeEach(()=>{setActivePinia(createPinia());vi.mocked(fetchThemePool).mockReset().mockResolvedValue(pool)})
describe('theme generation state',()=> {
 it('defaults to global on every opening and waits for confirmation',async()=> {
  const store=useThemeGeneratorStore();store.open(target)
  expect(store.restricted).toBe(false);expect(fetchThemePool).not.toHaveBeenCalled()
  store.restricted=true;store.close();store.open(target);expect(store.restricted).toBe(false)
  await store.generate();expect(fetchThemePool).toHaveBeenCalledWith(null,expect.any(AbortSignal),undefined)
  expect(store.results[target.key]).toMatchObject({label:'Tokens',scope:'global',href:'https://edhrec.com/tags/tokens/orzhov'})
  expect(store.target).toBeNull()
 })
 it('uses the requested commander scope and keeps results independent',async()=> {
  const store=useThemeGeneratorStore();store.open(target);store.restricted=true;await store.generate()
  expect(fetchThemePool).toHaveBeenCalledWith('commander',expect.any(AbortSignal),undefined)
  store.open({...target,key:'option-2'});await store.generate()
  expect(Object.keys(store.results)).toHaveLength(2)
 })
 it('reports empty pools and unavailable associations without switching scope',async()=> {
  const store=useThemeGeneratorStore();store.open({...target,identifiers:[]});store.restricted=true
  await store.generate();expect(store.error).toMatch(/associated/i);expect(fetchThemePool).not.toHaveBeenCalled()
  store.open(target);store.restricted=true;vi.mocked(fetchThemePool).mockResolvedValueOnce([])
  await store.generate();expect(store.error).toMatch(/No themes/i);expect(store.restricted).toBe(true)
 })
 it('keeps previous success during failures and permits same-scope retry',async()=> {
  const store=useThemeGeneratorStore();store.open(target);await store.generate()
  store.open(target);store.restricted=true;vi.mocked(fetchThemePool).mockRejectedValueOnce(new Error('offline'))
  await store.generate();expect(store.error).toMatch(/try again/i);expect(store.results[target.key]).toBeDefined()
  await store.generate();expect(store.results[target.key]?.scope).toBe('commander')
 })
})

describe('request races',()=> {
 it('ignores a cancelled reply and prevents double submit',async()=> {
  let finish!: (value:typeof pool)=>void
  vi.mocked(fetchThemePool).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}))
  const store=useThemeGeneratorStore();store.open(target)
  const pending=store.generate();await store.generate()
  expect(fetchThemePool).toHaveBeenCalledTimes(1)
  const signal=vi.mocked(fetchThemePool).mock.calls[0]![1]!
  store.close();expect(signal.aborted).toBe(true)
  finish(pool);await pending;expect(store.results).toEqual({})
 })
 it('retains only current targets and ignores old replies after a new request',async()=> {
  let finish!: (value:typeof pool)=>void
  vi.mocked(fetchThemePool).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}))
  const store=useThemeGeneratorStore();store.open(target);const pending=store.generate()
  store.retainTargets(['new']);expect(store.target).toBeNull()
  store.open({...target,key:'new'});await store.generate()
  finish([{slug:'old',label:'Old'}]);await pending
  expect(Object.keys(store.results)).toEqual(['new']);expect(store.results.new?.slug).toBe('tokens')
 })
 it('does not try alternate pair ordering for arbitrary failures',async()=> {
  vi.mocked(fetchThemePool).mockRejectedValueOnce(Object.assign(new Error('missing'),{}))
  const store=useThemeGeneratorStore();store.open({...target,identifiers:['pair-a','pair-b']});store.restricted=true
  await store.generate()
  expect(fetchThemePool).toHaveBeenCalledTimes(1)
  expect(store.restricted).toBe(true)
 })
})

it('tries alternate pair ordering on 404 and explains missing associations',async()=> {
 const store=useThemeGeneratorStore()
 store.open({...target,identifiers:['pair-a','pair-b']});store.restricted=true
 vi.mocked(fetchThemePool).mockRejectedValueOnce(new HttpError(404))
 await store.generate()
 expect(vi.mocked(fetchThemePool).mock.calls.map(call=>call[0])).toEqual(['pair-a','pair-b'])
 store.open(target);store.restricted=true
 vi.mocked(fetchThemePool).mockRejectedValueOnce(new HttpError(404))
 await store.generate();expect(store.error).toMatch(/Uncheck the limit/)
})
