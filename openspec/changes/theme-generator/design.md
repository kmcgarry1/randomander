# Design

## Context

See proposal.md for motivation and specs/commander-theme-generation/spec.md for the behavior contract.

The Vue 3/TypeScript/Vite app uses setup-style Pinia stores. DrawView and useHeroSummary resolve hero cards and pairs; ChoiceOptionsSection owns comparison actions. Existing commander-comparison requirements require reveal gating and preference-aware external links. useModalFocus already handles modal focus and Escape.

src/services/edhrec.ts fetches commander JSON, validates it, and caches a normalized EdhrecMeta whose tags are deliberately capped at four. Neither that result nor its cache is a full generation pool. randomanderMetadata.ts provides commander/pair identifiers and pair fallback ordering. Existing error handling is implemented even though improve-error-handling remains unarchived; this proposal does not archive or edit that change.

Read-only upstream inspection on 2026-11-30:
- https://edhrec.com/tags is the complete tag index; themes are a subset, and /themes redirects to /tags/themes.
- https://json.edhrec.com/pages/tags.json returns catalogue entries in container.json_dict.cardlists[].cardviews[]. Entry url is the tag route; slug/sanitized can identify the illustrative card instead and must not be used as the tag identifier.
- https://json.edhrec.com/pages/commanders/atraxa-praetors-voice.json supplies panels.taglinks with commander counts. Use positive counts, not taxonomy membership alone.
- https://json.edhrec.com/pages/tags/aristocrats.json supplies related_info identity routes. Orzhov is /tags/aristocrats/orzhov, not /tags/aristocrats/wb. Colourless uses /colorless and five colours /five-color.

## Goals / Non-Goals

**Goals:** Keep pool fetching separate from four-tag presentation; use existing transport, cache options, classification and URL safeguards; isolate transient feature state from persisted commander records.

**Non-Goals:** No new package, server/proxy, global stylesheet, history schema, popularity weighting, seed sharing, or broad store refactor. Existing metadata visibility does not disable a user-requested theme lookup. Existing external-link visibility still controls the resulting link.

## Decisions

### Full catalogue adapter

Add a focused service such as src/services/edhrecThemes.ts. Normalize to a compact entry containing label, canonical tag slug and validated tag path. Parse all catalogue tag cardviews and deduplicate by canonical path; validate the complete expected response shape. Do not cap at four or silently return a partial pool after malformed entries. Keep the existing badge decoder and cache unchanged. Fetch restricted candidates from the commander/pair document, selecting all valid positive-count taglinks. Reuse safe identifier and pair resolution conventions; a missing pair page is unavailable, not permission to substitute single-commander lists.

Use fetchJson with cancellation and the existing classified error conventions. Cache compact validated pools under separate versioned keys for global versus commander/pair scope, honoring existing cache settings and clear-cache behavior. Do not cache entire upstream pages or reuse the four-tag metadata cache. A static curated list was rejected because it cannot satisfy the requested entire catalogue.

### Exact colour routes

Add a pure URL helper with an explicit 32-identity mapping based on EDHREC's related_info routes: five mono colours, ten guilds, ten shards/wedges, five four-colour names, colourless and five-colour. Canonicalize WUBRG sets and use the union for pairs. Derive tag slugs from validated tag paths, then build and validate https://edhrec.com/tags/<tag>/<identity>. Never use card colour, the current search filter, an unchecked upstream href, or concatenated colour letters as the route. Missing identity is not equivalent to an explicit empty identity. This mapping avoids an extra fetch for every selected tag; fixture tests cover all 32 identities, and browser checks verify representative destinations. An empty filtered EDHREC page is valid inspiration and does not justify resampling or changing the global pool.

### Focused Pinia state and draw composable

Add a setup-style theme-generation store and a draw composable that accesses it through use...Store/storeToRefs, using relative imports. Keep scope, target fingerprint, loading/error state and results outside randomander's persisted envelopes. Use option identity plus card identifiers and colour identities for targeting; invalidate on replacement, partner changes, mode changes, or a new draw, even if a repeated draw yields identical cards. Cancel with AbortController and also check a request generation token before publishing. Comparison options retain independent results. Inject the random source in a pure sampling helper for deterministic tests; sample once uniformly from the deduplicated pool without consuming commander randomness.

Opening the dialog resets scope to global. Confirmation captures scope and target and disables duplicate submissions. Success closes the dialog and shows an accessible result next to the originating command zone; failure leaves scope and retry available. Reopening allows another generation, with repeats permitted. Dismissal aborts pending work without replacing an existing successful result. Changing targets closes the obsolete dialog and removes its result.

### Small accessible UI

Add a dedicated ThemeGeneratorDialog rather than extending the destructive-action ConfirmationDialog. Reuse useModalFocus, existing design tokens, Tailwind utilities, button patterns and ExternalLinkHint. Use the specified text with the EDHREC spelling corrected, an unchecked native labelled checkbox, Generate and Cancel controls, and an identified commander/pair target. A small result component displays label, scope and filtered link. Route HeroStage and ChoiceOptionsSection events through DrawView and the composable; gate actions on existing reveal/loading state. No action for sparks or a lone Background. Use the combined command zone for pairs; do not expose duplicate per-card pair generators.

This preserves existing comparison behavior and avoids new global CSS. Results are in memory only; History, Saved and Settings persistence remain untouched.

## Risks / Trade-offs

- Upstream undocumented shapes or routes change -> Keep normalization and routing isolated, record representative fixtures, reject invalid data, and show retryable feedback rather than a misleading pool.
- Server-side fetch success does not prove browser CORS access (the inspected response without Origin had no allow-origin header) -> Validate requests with the real app origin during implementation and production preview. If blocked, stop and report the integration blocker; introducing a proxy requires a separate design decision, not a silent scope expansion.
- Full catalogue size exceeds badge data -> Fetch lazily on confirmation, cache only compact entries with existing limits, and avoid fetching every tag page.
- Commander taxonomy can include unassociated entries -> Require positive association counts and test zero-count exclusion.
- Delayed responses or pair replacement -> Combine abort with target/request-token checks and test out-of-order completion.
- Global results may have no decks in the selected colours -> Preserve global sampling; the filtered destination can legitimately be empty.

## Migration Plan

Implement tests before each service, state and UI slice. Add the feature without altering v3 envelopes or v2 migration. Run npm run dev for browser interaction and network checks, npm run test and npm run build; use focused tests during development. Validate keyboard, narrow-screen and reduced-motion behavior plus existing metadata/History/Saved regressions. Roll back by reverting the feature commits; no user-data migration is required.

## Production integration revision

The owner selected production enablement on 2026-11-30 after reviewing the existing EDHREC build and CSP restrictions. Permit the theme adapter in production and allow https://json.edhrec.com in connect-src and deployment checks. Keep automatic post-draw metadata and deck-count filtering disabled. Update current architecture, privacy and service documentation to describe requests initiated only by Generate/Retry. Browser CORS access was verified without a proxy.

The owner subsequently confirmed that no explicit permission has been obtained and described the project as a limited-scope fan site. That rationale is recorded in docs/legal-service-review.md without representing it as third-party permission or a legal review. Implementation authorization stands; release approval remains unresolved.
