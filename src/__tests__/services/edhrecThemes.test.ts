import { describe, it, expect, vi, afterEach } from 'vitest'
import catalogue from '../fixtures/edhrecThemes/catalogue.json'
import commander from '../fixtures/edhrecThemes/commander.json'
import { decodeThemeCatalogue, decodeCommanderThemes, fetchThemePool } from '../../services/edhrecThemes'
import { fetchJson } from '../../services/http'
vi.mock('../../services/http', () => ({ fetchJson: vi.fn() }))
afterEach(() => vi.resetAllMocks())

describe('EDHREC theme pools', () => {
  it('uses every tag URL, not the illustrative card slug', () => {
    const pool = decodeThemeCatalogue(catalogue)
    expect(pool).toHaveLength(6)
    expect(pool[0]).toEqual({ label: 'Tokens', slug: 'tokens' })
  })
  it('deduplicates across catalogue sections', () => {
    const section = catalogue.container.json_dict.cardlists[0]
    expect(decodeThemeCatalogue({ container: { json_dict: { cardlists: [section, section] } } })).toHaveLength(6)
  })
  it('keeps all positive commander associations, excluding unused taxonomy', () => {
    const tags = commander.panels.taglinks.slice(0, 6)
    expect(decodeCommanderThemes({panels:{taglinks:[...tags,{slug:'unused',value:'Unused',count:0}]}})).toHaveLength(6)
  })
  it.each([null, {}, {container:{}}, {container:{json_dict:{cardlists:[{cardviews:[{name:'Bad',url:'https://evil.test/tags/test'}]}]}}}])('rejects malformed catalogues: %j', value => {
    expect(() => decodeThemeCatalogue(value)).toThrow()
  })
  it('distinguishes valid empty pools from missing data', () => {
    expect(decodeThemeCatalogue({container:{json_dict:{cardlists:[{cardviews:[]}]}}})).toEqual([])
    expect(decodeCommanderThemes({panels:{taglinks:[]}})).toEqual([])
    expect(() => decodeCommanderThemes({panels:{}})).toThrow()
    expect(() => decodeCommanderThemes({panels:{taglinks:[{value:'Bad',slug:'bad',count:-1}]}})).toThrow()
  })
  it('fetches separate global and pair sources without fallback', async () => {
    vi.mocked(fetchJson).mockResolvedValueOnce(catalogue).mockResolvedValueOnce(commander)
    await expect(fetchThemePool(null)).resolves.toHaveLength(6)
    await expect(fetchThemePool('tymna-the-weaver-thrasios-triton-hero')).resolves.toHaveLength(6)
    expect(vi.mocked(fetchJson).mock.calls.map(call=>call[0])).toEqual([
      'https://json.edhrec.com/pages/tags.json',
      'https://json.edhrec.com/pages/commanders/tymna-the-weaver-thrasios-triton-hero.json',
    ])
    vi.mocked(fetchJson).mockRejectedValueOnce(new Error('404'))
    await expect(fetchThemePool('missing')).rejects.toThrow('404')
    expect(fetchJson).toHaveBeenCalledTimes(3)
  })
  it('rejects unsafe identifiers before fetching', async () => {
    await expect(fetchThemePool('../bad')).rejects.toThrow()
    expect(fetchJson).not.toHaveBeenCalled()
  })
})
