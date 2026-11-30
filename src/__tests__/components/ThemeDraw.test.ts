import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import DrawView from '../../features/draw/DrawView.vue'
import { useRandomanderStore } from '../../stores/randomander'
import { useThemeGeneratorStore } from '../../stores/themeGenerator'
import { fetchThemePool } from '../../services/edhrecThemes'
import type { ScryfallCard } from '../../lib/scryfall'
vi.mock('../../services/edhrecThemes',()=>({fetchThemePool:vi.fn()}))
const card=(id:string,colors=['W','B']):ScryfallCard=>({id,name:id,scryfall_uri:`https://scryfall.com/card/test/${id}`,type_line:'Legendary Creature — Human',color_identity:colors})
beforeEach(()=>{localStorage.clear();vi.mocked(fetchThemePool).mockReset().mockResolvedValue([{label:'Tokens',slug:'tokens'}])})
afterEach(cleanup)
function setup(cards=[card('Commander')]) {
 const pinia=createPinia();setActivePinia(pinia);const store=useRandomanderStore()
 store.options.twoChoices=false;store.display.enablePrestigeReveal=false;store.display.showTags=false;store.cards=cards
 render(DrawView,{global:{plugins:[pinia]}})
 return {store,themes:useThemeGeneratorStore()}
}
describe('theme draw integration',()=> {
 it('generates on request without mutating the draw, history or saved data',async()=> {
  const {store}=setup();const before=JSON.stringify([store.cards,store.history,store.saved])
  await fireEvent.click(await screen.findByRole('button',{name:/Generate random theme/}))
  expect(fetchThemePool).not.toHaveBeenCalled()
  await fireEvent.click(screen.getByRole('button',{name:'Generate'}))
  await screen.findByText('Random theme: Tokens')
  expect(screen.getByRole('link',{name:/Explore Tokens/})).toHaveAttribute('href','https://edhrec.com/tags/tokens/orzhov')
  expect(JSON.stringify([store.cards,store.history,store.saved])).toBe(before)
  store.display.showLinks=false;await nextTick();expect(screen.queryByRole('link',{name:/Explore Tokens/})).not.toBeInTheDocument()
 })
 it('uses pair associations and combined colours, then clears obsolete results',async()=> {
  const {store,themes}=setup([card('Tymna the Weaver',['W','B']),card('Thrasios Triton Hero',['U','G'])])
  await fireEvent.click(await screen.findByRole('button',{name:/Generate random theme/}))
  await fireEvent.click(screen.getByRole('checkbox'))
  await fireEvent.click(screen.getByRole('button',{name:'Generate'}))
  await screen.findByText('Random theme: Tokens')
  expect(vi.mocked(fetchThemePool).mock.calls[0]?.[0]).toContain('tymna')
  expect(screen.getByRole('link',{name:/Explore Tokens/})).toHaveAttribute('href','https://edhrec.com/tags/tokens/witch-maw')
  store.cards=[card('New commander')];await nextTick()
  expect(themes.results).toEqual({});expect(screen.queryByText('Random theme: Tokens')).not.toBeInTheDocument()
 })
 it('targets comparison options independently',async()=> {
  const {store,themes}=setup();store.options.twoChoices=true
  store.choices=[{id:'one',cards:[card('One')]},{id:'two',cards:[card('Two',['G'])]}]
  await nextTick()
  const buttons=await screen.findAllByRole('button',{name:/Generate random theme/})
  expect(buttons).toHaveLength(2)
  await fireEvent.click(buttons[1]!);expect(screen.getByRole('dialog')).toHaveTextContent('Two')
  await fireEvent.click(screen.getByRole('button',{name:'Generate'}));await screen.findByText('Random theme: Tokens')
  expect(Object.values(themes.results)[0]?.href).toContain('/mono-green')
  store.choices[0]!.cards.push(card('Partner',['U']))
  store.history=[{id:'follow-up',createdAt:new Date().toISOString(),mode:'commander',options:{...store.options},cards:[],choices:store.choices}]
  await nextTick()
  expect(Object.values(themes.results)).toHaveLength(1)
  expect(Object.values(themes.results)[0]?.href).toContain('/mono-green')
 })
 it('gates unavailable targets and cancels pending work on mode change',async()=> {
  const {store,themes}=setup();await screen.findByRole('button',{name:/Generate random theme/})
  store.isLoading=true;await nextTick();expect(screen.queryByRole('button',{name:/Generate random theme/})).not.toBeInTheDocument()
  store.isLoading=false;store.cards=[{...card('Background'),type_line:'Legendary Enchantment — Background'}];await nextTick()
  expect(screen.queryByRole('button',{name:/Generate random theme/})).not.toBeInTheDocument()
  store.cards=[card('Commander')];await nextTick()
  await fireEvent.click(await screen.findByRole('button',{name:/Generate random theme/}))
  vi.mocked(fetchThemePool).mockImplementationOnce(()=>new Promise(()=>{}))
  await fireEvent.click(screen.getByRole('button',{name:'Generate'}))
  store.mode='spark';await nextTick()
  await waitFor(()=>expect(themes.target).toBeNull())
  expect(vi.mocked(fetchThemePool).mock.calls[0]?.[1]?.aborted).toBe(true)
  expect(screen.queryByRole('button',{name:/Generate random theme/})).not.toBeInTheDocument()
 })
})
