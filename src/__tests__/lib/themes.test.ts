import { describe, expect, it } from 'vitest'
import identities from '../fixtures/edhrecThemes/identities.json'
import { themeUrl, sampleTheme } from '../../lib/themes'
describe('theme destinations', () => {
 for (const item of identities.related_info.flatMap(section=>section.items)) {
  it(`uses EDHREC's ${item.textLeft} route`,()=> {
   expect(themeUrl('aristocrats',[{color_identity:item.colors.filter(c=>c!=='c').map(c=>c.toUpperCase())}])).toBe(`https://edhrec.com${item.url}`)
  })
 }
 it('unions pair identity independently of order',()=>expect(themeUrl('tokens',[{color_identity:['B','W']},{color_identity:['U','W']}])).toBe('https://edhrec.com/tags/tokens/esper'))
 it('rejects unsafe slugs and missing identities',()=> {
  expect(themeUrl('../bad',[{color_identity:[]}])).toBeNull()
  expect(themeUrl('tokens',[{}])).toBeNull()
  expect(themeUrl('tokens',[{color_identity:['X']}])).toBeNull()
  expect(themeUrl('tokens',[])).toBeNull()
 })
})
describe('uniform theme sampling',()=> {
 const pool=[{label:'A',slug:'a'},{label:'B',slug:'b'},{label:'C',slug:'c'}]
 it('gives each distinct candidate equal intervals',()=> {
  expect([0,0.34,0.999].map(n=>sampleTheme([...pool,pool[0]!],()=>n)?.slug)).toEqual(['a','b','c'])
 })
 it('allows repeats and handles an empty pool',()=> {
  expect(sampleTheme(pool,()=>0)).toEqual(sampleTheme(pool,()=>0))
  expect(sampleTheme([],()=>0)).toBeNull()
 })
})
