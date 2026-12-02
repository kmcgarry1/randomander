import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import DrawView from '../../features/draw/DrawView.vue';
import ErrorBanner from '../../features/draw/components/ErrorBanner.vue';
import { NetworkError, StorageError, ValidationError } from '../../lib/appError';
import { useRandomanderStore } from '../../stores/randomander';
beforeEach(() => localStorage.clear());
describe('visible Universes Beyond preference', () => {
  it('operates outside collapsed modes and Filters in empty and result states', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const store = useRandomanderStore();
    render(DrawView, { global: { plugins: [pinia] } });
    const user = userEvent.setup();
    const control = screen.getByRole('switch', { name: 'Exclude Universes Beyond' });
    expect(control.closest('#draw-controls-panel')).toBeNull();
    expect(control).not.toBeChecked();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Magic-themed equivalents remain eligible.')).toBeVisible();
    await user.click(control);
    expect(store.options.excludeUniversesBeyond).toBe(true);
    expect(store.summaryChips).toContain('No Universes Beyond');
    expect(within(screen.getByRole('region', { name: 'Active filters' })).getByText('No Universes Beyond')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Filters' })).toHaveTextContent('(1)');
    store.cards = [{ id: 'existing', name: 'Existing', scryfall_uri: 'https://scryfall.com/card/test/existing' }];
    await nextTick();
    expect(control).toBeVisible();
    store.mode = 'spark';
    await nextTick();
    expect(control).toBeDisabled();
    expect(control).toBeChecked();
    expect(control).toHaveAccessibleDescription('Applies to Commander and Partner');
    expect(store.summaryChips).not.toContain('No Universes Beyond');
    expect(screen.queryByText('No Universes Beyond')).not.toBeInTheDocument();
    store.mode = 'partner';
    await nextTick();
    expect(control).toBeEnabled();
    expect(control).toBeChecked();
    control.focus();
    await user.keyboard(' ');
    expect(control).not.toBeChecked();
    expect(store.summaryChips).not.toContain('No Universes Beyond');
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    expect(store.isOptionsOpen).toBe(true);
  });
});
describe('captured-filter recovery wording', () => {
  it('explains draw replay before activation', () => {
    render(ErrorBanner, { props: { error: new NetworkError('timeout', 'Timed out'), replayUsesPreviousFilters: true } });
    expect(screen.getByRole('button', { name: 'Retry with previous filters' })).toBeVisible();
    expect(screen.getByText(/Randomize uses the filters currently shown/)).toBeVisible();
  });
  it('explains an empty filtered pool without a server-outage claim', () => {
    render(ErrorBanner, { props: { error: new NetworkError('http-error', 'Not found', { metadata: { status: 404 } }), replayUsesPreviousFilters: true } });
    expect(screen.getByText('No cards matched the active filters.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry with previous filters' })).toBeVisible();
  });
  it('preserves storage retry labels', () => {
    render(ErrorBanner, { props: { error: new StorageError('write-failed', 'Unavailable'), replayUsesPreviousFilters: false } });
    expect(screen.queryByRole('button', { name: 'Retry with previous filters' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });
  it('retains the cache-clearing meaning of combined replay', () => {
    render(ErrorBanner, { props: { error: new ValidationError('schema-mismatch', 'Invalid'), replayUsesPreviousFilters: true } });
    expect(screen.getByRole('button', { name: /Clear Cache.*previous filters/i })).toBeVisible();
  });
});
