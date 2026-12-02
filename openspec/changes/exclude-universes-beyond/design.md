# Design

## Context

See proposal.md for motivation and the two delta specs for behavior. The user confirmed that Magic-themed equivalents stay eligible and Spark stays outside this filter.

Observed on main at `994b660`:
- `randomander.ts` has both exposed computed queries and an immutable `captureRequestConfig()` query map. Requests use the latter. Updating only `commanderQuery` would miss actual draws and follow-ups.
- `fetchPartnerForCard()` uses `fetchCardByExactName()` for fixed named partners, bypassing query filters; other partner families and Backgrounds use candidate queries.
- Request signatures and a synchronous options watcher cancel obsolete draws. `resultProvenance` and recovery operations snapshot options.
- `randomanderPersistence.ts` explicitly encodes/decodes option fields; `recoveryRecord.ts` separately validates them. A store-only boolean would not survive every persistence/recovery path.
- OptionsModal uses existing switches, while DrawView's filter chips and the store's summary chips are separate projections.
- Scryfall card decoding does not retain a definitive Universes Beyond classification. Do not infer it from names, set codes, or security stamps.

## Goals / Non-Goals

**Goals:** Make one effective eligibility policy feed every relevant query, preserve immutable request semantics, and add the option without changing the existing storage-envelope version or request limits.

**Non-Goals:** A taxonomy database, per-franchise filtering, broad store refactoring, extra classification requests for each random candidate, or any changes to Spark eligibility.

## Decisions

### 1. Classify printings through Scryfall queries

Use the full `-is:universesbeyond` query clause when the captured mode is not Spark and `excludeUniversesBeyond` is true. Centralize clause construction so exposed queries and the captured query map agree. Apply it to commander, partner pool, generic partner, Friends Forever, Doctor, Background, and commander-for-Background queries; never append it to Spark queries.

This respects the approved printing-level semantics: Magic-themed equivalents remain eligible. A set blacklist would become stale and would mishandle crossover printings in mixed sets. Banning oracle identities would incorrectly exclude approved equivalents. A local security-stamp heuristic is not an authoritative classification.

Read-only Scryfall API probes on 2026-12-01 accepted the full predicate and returned a non-Universes-Beyond Greymond printing for the constrained exact-name search. Scryfall can return a canonical Magic name for an alternate-name printing, so tests must distinguish printing IDs/artwork rather than assuming a card's display name alone establishes eligibility.

Evidence: [Scryfall search API](https://scryfall.com/docs/api/cards/search), [Universes Beyond commander query](https://api.scryfall.com/cards/search?q=is%3Acommander%20is%3Auniversesbeyond), [eligible Greymond query](https://api.scryfall.com/cards/search?q=is%3Acommander%20-is%3Auniversesbeyond%20%21%22Greymond%2C%20Avacyn%27s%20Stalwart%22). The predicate was verified through API responses; no live API call belongs in CI acceptance tests.

### 2. Constrain fixed named partners at lookup time

Keep the current named endpoint when exclusion is ineffective. When effective, select through the existing random-card service with an exact-name query plus Commander legality and the exclusion clause. Escape embedded quotes and backslashes before constructing the exact-name term. Reuse workflow cancellation, call accounting, and pacing arguments.

Keep existing pair legality, color-union, and popularity checks after lookup. No eligible printing produces the existing bounded candidate mismatch/no-results path; do not retry an unrestricted named endpoint or substitute an unrelated partner. Existing unfiltered named-cache entries cannot satisfy this new constrained request. If service helpers later cache constrained queries, their keys must include the complete query.

Alternatives rejected: filtering only random queries leaves a named-partner bypass; fetching unfiltered by name and guessing classification cannot guarantee printing eligibility; adding a second verification request to every candidate consumes request budget unnecessarily.

### 3. Add a backward-compatible option throughout the state contract

Add `excludeUniversesBeyond: boolean`, default false, to options/defaults, explicit persistence encoding/decoding, request snapshots, signatures, recovery normalization, and collection provenance. Missing values in supported older records normalize to false; malformed values follow the relevant existing decoder's repair/rejection policy. Normalize missing recovery fields before strict validation so valid older recovery records are not discarded.

Preserve the stored flag when entering Spark; derive effectiveness from mode. This differs deliberately from the existing Game Changers option, which is reset outside Spark. Add the option to workflow invalidation so toggling it in Commander/Partner cancels old work, clears the active draw, and prevents late commits. Explicit retry restores the captured options, including the flag, through the existing recovery-input path. History/Saved records stay intact; no bulk collection rewrite or cache purge is needed.

Alternatives rejected: resetting the preference on mode change surprises returning users; reading live options during requests permits mixed-policy results; a new storage version is unnecessary for an optional field with a compatible default.

### 4. Expose the preference directly in Draw

Place one accessible switch labeled **Exclude Universes Beyond** beside Draw's existing Filters control, outside the panel and collapsed mode controls. Use the existing switch styling and Pinia preference binding; do not duplicate the switch inside OptionsModal. Helper text explains that Magic-themed equivalents remain eligible. The switch is always exposed in Draw, including the empty and result states; this means normal page content, not a new floating or sticky control.

In Spark, retain the checked state but disable the switch and associate the visible explanation **Applies to Commander and Partner** with it. Returning to Commander/Partner restores operability without resetting the preference. Add **No Universes Beyond** to DrawView's filter chips/count and the store summary only while effective. Preserve immediate application and existing modal behavior for the other filters. Allow the label and explanation to wrap at 320px.

This placement was confirmed during exploration on 2026-12-02. Hiding the preference in Filters or removing it in Spark would make it harder to discover and obscure whether the stored choice was retained.

Use the existing no-matching-cards feedback path for an empty constrained pool; the message must refer to active filters and retain the user's choice. Do not introduce a separate settings screen or new confirmation dialog.

### 5. Make captured-filter retry explicit

Keep the existing recovery contract: retry restores the failed operation's captured mode/options. Label the draw/partner replay action **Retry with previous filters**, with an associated explanation such as **Restores the filters used for the failed draw. Randomize uses the filters currently shown.** Apply this distinction in the recovery presentation using the operation kind; do not globally rename storage retries in the shared error-message mapping.

For example, a failed draw captured with exclusion off can restore off after the user turns it on. The switch and summaries must visibly reflect the restored inputs. In contrast, Randomize after that same failure must use the current on value. Test both branches, including named/choice partner replay. Existing cache-clearing recovery actions must retain their cache-clearing meaning and explain previous-filter replay if they also replay an operation.

The user confirmed this distinction on 2026-12-02. Reinterpreting Retry as a new request with current filters would break the established captured-input semantics, particularly for follow-up partner requests. No additional confirmation dialog is needed.

## Risks / Trade-offs

- **Scryfall classification changes:** Follow its current predicate rather than pinning a local set list. Keep deterministic fixture contracts for the query path.
- **Smaller or empty partner families:** Bound candidate selection with the existing 24-call budget and deadline; report no match instead of dropping the exclusion.
- **Canonical names and alternate printings:** Exercise equivalent printings and named-partner relationships with distinct fixture IDs and existing legality checks; do not classify by name.
- **Missed state path:** Test both persistence and recovery decoders, both UI summaries, direct queries and captured workflows, and cancellation on toggle.
- **CI instability:** Put query/persistence permutations in unit/store tests. Use one mocked browser flow for the visible switch, reload, and mode transition rather than live network sampling or timing-based waits.

## Migration Plan

1. Add tests first, then the optional field and compatible decoding across preferences, collections, and recovery records.
2. Wire effective query construction, the constrained named-partner lookup, workflow signatures, and cancellation.
3. Add the always-exposed Draw switch, both summary projections, and explicit previous-filter recovery wording; run focused tests, the mocked UI flow, test type checking, and the production build.
4. Roll back by reverting the scoped implementation commits. Older code ignores the extra persisted option; the current storage envelope and collection data remain compatible. Disabling the switch restores the unrestricted pool without any data migration.
