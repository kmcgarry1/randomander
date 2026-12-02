# Proposal

## Why

Players who prefer Magic-themed commanders currently cannot exclude Universes Beyond from their draws. A persistent filter should express that preference consistently across commander selections, partner pairings, comparison options, and follow-up requests.

## What Changes

- Add an opt-in **Exclude Universes Beyond** switch directly in Draw beside Filters, visible without opening a panel or expanding mode controls, and defaulting to off for existing and new users. Keep it visible but disabled in Spark with **Applies to Commander and Partner** explanatory text.
- Exclude printings classified by Scryfall as Universes Beyond while allowing Magic-themed equivalents, including Universes Within versions. Do not ban an entire card identity merely because it also has a crossover printing.
- Apply the setting to every newly selected card in Commander and Partner workflows, including both comparison options, partners, Backgrounds, and commanders selected for Backgrounds. Named-partner requests must obey it too.
- Persist the preference, include it in active-filter summaries and saved request options, and preserve it across retries. Switching to Spark keeps the preference but does not apply or count it there.
- Label captured draw/partner recovery **Retry with previous filters**; it restores the failed operation's settings. **Randomize** starts a fresh draw using the settings currently shown.
- Report an empty eligible pool without silently relaxing the filter. Preserve History and Saved collections.

Out of scope: filtering Spark cards, removing existing collection entries, excluding Magic-themed equivalents, franchise-specific controls, and a manually maintained set blacklist.

## Capabilities

### New Capabilities
- `commander-eligibility`: Consistent printing eligibility across commander and partner selection, follow-up actions, request snapshots, and recovery.

### Modified Capabilities
- `draw-discovery`: Expose the exclusion switch directly in Draw, show its effective state in the filter summary, and distinguish captured-settings recovery from a new draw.

## Impact

- `src/stores/randomander.ts`: Options, query construction, workflow signatures/invalidation, summaries, named-partner selection, and result provenance.
- `src/stores/randomanderPersistence.ts` and `src/stores/recoveryRecord.ts`: Backward-compatible option encoding, decoding, and recovery snapshots.
- `src/features/draw/DrawView.vue`: Always-exposed switch beside Filters, explanation, chip, and count; keep the existing Filters panel for other settings.
- Draw recovery presentation (`src/features/draw/components/ErrorBanner.vue` and associated recovery-label mapping): Explicit captured-filter retry label without renaming unrelated storage recovery actions.
- Existing Scryfall request helpers and their tests: Preserve query constraints, cache separation, request budgets, and pair legality checks.
- No new dependency, backend, or storage-envelope version is proposed. Tests use deterministic upstream fixtures rather than live Scryfall.
