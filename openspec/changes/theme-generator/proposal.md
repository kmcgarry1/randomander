# Proposal

## Why

After finding a commander, users need a deckbuilding direction. A random EDHREC theme or tag provides inspiration, with an optional commander-specific pool and a colour-filtered destination for further exploration.

## What Changes

- Offer Generate random theme for each revealed commander or completed command-zone pair, including comparison options.
- Open a scope dialog explaining the full EDHREC theme/tag pool and providing an unchecked checkbox to restrict generation to the selected commander or pair.
- Choose one uniformly random, deduplicated entry from the selected full pool; display it with an EDHREC link filtered to the command zone's colour identity.
- Handle unavailable associations, empty pools, failed requests, cancellation, and changed commanders without silently changing scope.
- Enable user-requested theme lookups in production by updating the endpoint build policy, CSP, deployment checks and privacy documentation; automatic metadata features remain disabled.
- Keep existing metadata badges, saved/history records, and display preferences compatible. Theme results are session-only; deck generation and saving themes are out of scope.

## Capabilities

### New Capabilities

- `commander-theme-generation`: Scope selection, random EDHREC theme/tag generation, commander-bound results, and colour-filtered navigation.

### Modified Capabilities

None. Existing commander-comparison requirements remain applicable and unchanged.

## Impact

- DrawView, HeroStage, and comparison option actions; a small dedicated dialog and result component.
- A focused Pinia store/composable and EDHREC catalogue service using existing HTTP, validation, cache, URL safety, and modal-focus infrastructure.
- Unit/component tests and browser verification. No new dependency, global CSS, persisted-state migration, or change to commander draw randomness is planned.
