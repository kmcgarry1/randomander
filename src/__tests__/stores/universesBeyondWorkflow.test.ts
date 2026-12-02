import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRandomanderStore, DRAW_WORKFLOW_CALL_BUDGET } from '../../stores/randomander';
import type { ScryfallCard } from '../../lib/scryfall';
import { setCachedValue, clearCache } from '../../lib/cache';
const card = (id: string, extra: Partial<ScryfallCard> = {}): ScryfallCard => ({ id, name: id, scryfall_uri: `https://scryfall.com/card/test/${id}`, type_line: 'Legendary Creature — Human', color_identity: ['W'], ...extra });
const response = (data: unknown, status = 200) => ({ ok: status === 200, status, headers: new Headers(), json: async () => data }) as Response;
const finish = async (promise: Promise<unknown>) => { await vi.runAllTimersAsync(); await promise; };
const clause = '-is:universesbeyond';
let clock = Date.now();
describe('Universes Beyond request contracts', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(clock += 60000); localStorage.clear(); setActivePinia(createPinia()); });
  afterEach(async () => { await clearCache(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); localStorage.clear(); });
  it.each([false, true])('constrains exposed queries and both commander choices: %s', async (enabled) => {
    const store = useRandomanderStore();
    store.options.excludeUniversesBeyond = enabled;
    store.options.selectedColors = ['W'];
    store.options.twoChoices = true;
    for (const query of [store.commanderQuery, store.partnerPoolQuery, store.genericPartnerQuery, store.friendsForeverQuery, store.doctorsQuery, store.backgroundQuery]) {
      expect(query.includes(clause)).toBe(enabled);
      expect(query).toContain('legal:commander');
    }
    let id = 0;
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(card(`choice-${++id}`))));
    vi.stubGlobal('fetch', fetch);
    await finish(store.randomize());
    expect(store.choices).toHaveLength(2);
    for (const [url] of fetch.mock.calls as unknown as [
      string
    ][]) {
      const query = new URL(url).searchParams.get('q')!;
      expect(query.includes(clause)).toBe(enabled);
      expect(query).toContain('legal:commander');
      expect(query).toContain('ci<=w');
    }
    expect(store.history[0]?.options.excludeUniversesBeyond).toBe(enabled);
  });
  it('retains color and EDHREC rank constraints with exclusion', async () => {
    const store = useRandomanderStore();
    store.options.excludeUniversesBeyond = true;
    store.options.useRankCutoff = true;
    store.options.selectedColors = ['W'];
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response({ object: 'list', total_cards: 1, data: [card('ranked')] })));
    vi.stubGlobal('fetch', fetch);
    await finish(store.randomize());
    expect(store.cards[0]?.id).toBe('ranked');
    const url = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(url.pathname).toBe('/cards/search');
    expect(url.searchParams.get('order')).toBe('edhrec');
    expect(url.searchParams.get('q')).toContain(clause);
    expect(url.searchParams.get('q')).toContain('ci<=w');
  });
  it('retains the preference but leaves all three Spark cards unrestricted', async () => {
    const store = useRandomanderStore();
    store.options.excludeUniversesBeyond = true;
    store.mode = 'spark';
    let id = 0;
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(card(`spark-${++id}`))));
    vi.stubGlobal('fetch', fetch);
    await finish(store.randomize());
    expect(store.cards).toHaveLength(3);
    expect(fetch.mock.calls.every(args => !decodeURIComponent(String(args[0])).includes(clause))).toBe(true);
    expect(store.options.excludeUniversesBeyond).toBe(true);
    store.mode = 'partner';
    expect(store.options.excludeUniversesBeyond).toBe(true);
  });
  describe.each([false, true])('follow-ups with exclusion %s', (enabled) => {
    it.each([
      ['Partner', 'Partner', 'Legendary Creature — Human', 'keyword:partner'],
      ['Friends forever', 'Friends forever', 'Legendary Creature — Human', 'keyword:"friends forever"'],
      ["Doctor’s companion", '', 'Legendary Creature — Time Lord Doctor', 'type:doctor'],
      ['Choose a Background', '', 'Legendary Enchantment — Background', 'type:background'],
    ])('constrains %s follow-ups', async (text, partnerText, type, queryPart) => {
      const store = useRandomanderStore();
      store.mode = 'partner';
      store.options.excludeUniversesBeyond = enabled;
      store.cards = [card('primary', { oracle_text: text.replace('’', "'") })];
      const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(card('partner', { oracle_text: partnerText, type_line: type }))));
      vi.stubGlobal('fetch', fetch);
      await finish(store.randomizePartnerForPrimary());
      expect(store.cards).toHaveLength(2);
      expect(decodeURIComponent(String(fetch.mock.calls[0]?.[0])).includes(clause)).toBe(enabled);
      expect(decodeURIComponent(String(fetch.mock.calls[0]?.[0]))).toContain(queryPart);
    });
  });
  it.each([false, true])('constrains commander-for-Background: %s', async (enabled) => {
    const store = useRandomanderStore();
    store.options.excludeUniversesBeyond = enabled;
    store.cards = [card('background', { type_line: 'Legendary Enchantment — Background' })];
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(card('commander', { oracle_text: 'Choose a Background' }))));
    vi.stubGlobal('fetch', fetch);
    await finish(store.randomizeCommanderForBackground());
    expect(store.cards).toHaveLength(2);
    expect(decodeURIComponent(String(fetch.mock.calls[0]?.[0])).includes(clause)).toBe(enabled);
  });
  it.each(['Magic Partner', 'Partner "Quoted"', 'Alternate Partner'])('uses a constrained named search for %s despite unrestricted cache', async (name) => {
    const store = useRandomanderStore();
    store.options.excludeUniversesBeyond = true;
    store.cacheSettings.enabled = true;
    store.cards = [card('primary', { oracle_text: `Partner with ${name}` })];
    await setCachedValue(`https://api.scryfall.com/cards/named?exact=${encodeURIComponent(name)}`, card('excluded-printing', { name }), 60000, 10);
    const partner = card('magic-printing', { name: name === 'Alternate Partner' ? 'Alternate Partner // Reverse' : name, card_faces: name === 'Alternate Partner' ? [{ name }] : undefined, oracle_text: 'Partner with primary' });
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(partner)));
    vi.stubGlobal('fetch', fetch);
    await finish(store.randomizePartnerForPrimary());
    expect(store.cards[1]?.id).toBe('magic-printing');
    const url = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(url.pathname).toBe('/cards/random');
    expect(url.searchParams.get('q')).toBe(`!"${name.replaceAll('"', '\\"')}" legal:commander ${clause}`);
  });
  it('keeps exclusion enabled after no match and never falls back to named lookup', async () => {
    const store = useRandomanderStore();
    store.options.excludeUniversesBeyond = true;
    store.cards = [card('primary', { oracle_text: 'Partner with Excluded Partner' })];
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response({ object: 'error', details: 'No cards found' }, 404)));
    vi.stubGlobal('fetch', fetch);
    await finish(store.randomizePartnerForPrimary());
    expect(store.cards).toHaveLength(1);
    expect(store.options.excludeUniversesBeyond).toBe(true);
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(DRAW_WORKFLOW_CALL_BUDGET);
    expect(fetch.mock.calls.every(args => String(args[0]).includes('/cards/random'))).toBe(true);
    expect(store.errorMessage).toContain('No cards matched the active filters');
  });
  it.each([false, true])('constrains both initial Partner choices: %s', async (enabled) => {
    const store = useRandomanderStore();
    store.mode = 'partner';
    store.options.twoChoices = true;
    store.options.excludeUniversesBeyond = enabled;
    let id = 0;
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(card(`partner-${++id}`, { oracle_text: 'Partner' }))));
    vi.stubGlobal('fetch', fetch);
    await finish(store.randomize());
    expect(store.choices).toHaveLength(2);
    expect(store.choices.every(choice => choice.cards.length === 2)).toBe(true);
    expect(fetch.mock.calls.length).toBe(4);
    for (const [url] of fetch.mock.calls)
      expect(new URL(String(url)).searchParams.get('q')!.includes(clause)).toBe(enabled);
  });
  it('replays a named choice partner with captured filters and preserves the other choice', async () => {
    const store = useRandomanderStore();
    store.options.twoChoices = true;
    const primary = card('primary', { oracle_text: 'Partner with Magic Partner' });
    store.choices = [{ id: 'one', cards: [primary] }, { id: 'two', cards: [card('untouched')] }];
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL) => Promise.resolve(response({}, 404))));
    await finish(store.randomizePartnerForChoice(0));
    store.options.excludeUniversesBeyond = true;
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(card('magic', { name: 'Magic Partner', oracle_text: 'Partner with primary' }))));
    vi.stubGlobal('fetch', fetch);
    await finish(store.retryLastOperation());
    expect(store.options.excludeUniversesBeyond).toBe(false);
    expect(String(fetch.mock.calls[0]?.[0])).toContain('/cards/named');
    expect(store.choices[0]?.cards).toHaveLength(2);
    expect(store.choices[1]?.cards[0]?.id).toBe('untouched');
  });
  it('keeps named transport retries constrained and within the workflow budget', async () => {
    const store = useRandomanderStore();
    store.options.excludeUniversesBeyond = true;
    store.cards = [card('primary', { oracle_text: 'Partner with Magic Partner' })];
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response({}, 503)));
    vi.stubGlobal('fetch', fetch);
    await finish(store.randomizePartnerForPrimary());
    expect(fetch.mock.calls.length).toBeGreaterThan(1);
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(DRAW_WORKFLOW_CALL_BUDGET);
    for (const [url] of fetch.mock.calls)
      expect(new URL(String(url)).searchParams.get('q')).toContain(clause);
    expect(store.history).toEqual([]);
  });
  it('rejects an unrelated named response without weakening legality', async () => {
    const store = useRandomanderStore();
    store.options.excludeUniversesBeyond = true;
    store.cards = [card('primary', { oracle_text: 'Partner with Magic Partner' })];
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(card('unrelated', { oracle_text: 'Partner with primary' })))));
    await finish(store.randomizePartnerForPrimary());
    expect(store.cards).toHaveLength(1);
    expect(store.history).toEqual([]);
    expect(store.errorMessage).toContain('not the named partner');
  });
  it('preserves the named-partner deck limit with exclusion enabled', async () => {
    await import('../../services/edhrec');
    const store = useRandomanderStore();
    store.options.excludeUniversesBeyond = true;
    store.options.limitByDecks = true;
    store.options.maxDecks = 100;
    store.cards = [card('primary', { oracle_text: 'Partner with Magic Partner' })];
    const fetch = vi.fn((input: RequestInfo | URL) => Promise.resolve(response(String(input).includes('json.edhrec.com')
      ? { container: { json_dict: { card: { num_decks: 500 } } } }
      : card('magic', { name: 'Magic Partner', oracle_text: 'Partner with primary' }))));
    vi.stubGlobal('fetch', fetch);
    await finish(store.randomizePartnerForPrimary());
    expect(store.cards).toHaveLength(1);
    expect(store.errorMessage).toContain('deck limit');
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get('q')).toContain(clause);
  });
  it('cancels a constrained named lookup and preserves existing collections', async () => {
    const store = useRandomanderStore();
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(card('existing')))));
    await finish(store.randomize());
    await store.saveCurrent();
    const previousHistory = JSON.stringify(store.history);
    const previousSaved = JSON.stringify(store.saved);
    store.options.excludeUniversesBeyond = true;
    store.cards = [card('primary', { oracle_text: 'Partner with Magic Partner' })];
    let resolve!: (value: Response) => void;
    const fetch = vi.fn((_input: RequestInfo | URL) => new Promise<Response>(done => { resolve = done; }));
    vi.stubGlobal('fetch', fetch);
    const draw = store.randomizePartnerForPrimary();
    await vi.advanceTimersByTimeAsync(150);
    store.options.excludeUniversesBeyond = false;
    resolve(response(card('magic', { name: 'Magic Partner', oracle_text: 'Partner with primary' })));
    await finish(draw);
    expect(store.cards).toEqual([]);
    expect(JSON.stringify(store.history)).toBe(previousHistory);
    expect(JSON.stringify(store.saved)).toBe(previousSaved);
  });
  it('cancels work on a changed preference and rejects a late response without history', async () => {
    let resolve!: (value: Response) => void;
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL) => new Promise<Response>(done => { resolve = done; })));
    const store = useRandomanderStore();
    const draw = store.randomize();
    await vi.advanceTimersByTimeAsync(0);
    store.options.excludeUniversesBeyond = true;
    resolve(response(card('late')));
    await finish(draw);
    expect(store.cards).toEqual([]);
    expect(store.history).toEqual([]);
    expect(store.isLoading).toBe(false);
  });
  it.each(['retry', 'randomize'])('%s uses the appropriate captured or current filters', async (action) => {
    const store = useRandomanderStore();
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL) => Promise.resolve(response({}, 404))));
    await finish(store.randomize());
    store.options.excludeUniversesBeyond = true;
    const fetch = vi.fn((_input: RequestInfo | URL) => Promise.resolve(response(card('recovered'))));
    vi.stubGlobal('fetch', fetch);
    await finish(action === 'retry' ? store.retryLastOperation() : store.randomize());
    expect(store.options.excludeUniversesBeyond).toBe(action !== 'retry');
    expect(decodeURIComponent(String(fetch.mock.calls[0]?.[0])).includes(clause)).toBe(action !== 'retry');
    expect(store.history[0]?.options.excludeUniversesBeyond).toBe(action !== 'retry');
  });
});
