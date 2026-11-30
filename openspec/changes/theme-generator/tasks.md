# Tasks

## 1. EDHREC pools and filtered destinations

- [x] 1.1 Record compact representative catalogue, commander-association and colour-route fixtures with source URLs; verify global and commander JSON requests from the actual app browser origin and stop with a documented blocker if CORS prevents access.
- [x] 1.2 Write failing service tests for the full catalogue, tag URLs versus illustrative-card slugs, duplicates, more than four tags, positive/zero association counts, malformed responses, missing commander/pair pages and empty pools; verify each targets the specified contract.
- [x] 1.3 Implement the focused EDHREC theme service using existing transport, validation and safe identifiers; verify the service tests pass without changing four-tag metadata behavior.
- [x] 1.4 Write cache/cancellation tests first, then add separate versioned compact-pool caching with existing preferences and clear-cache semantics; verify disabled cache, expired/invalid entries, abort and network failure behavior through focused tests.
- [x] 1.5 Write tests for all 32 colour identities, pair unions, missing identity and unsafe tag paths, then implement the pure filtered-link helper; verify URLs against recorded EDHREC identity routes and confirm representative colourless, two-colour, four-colour and five-colour destinations.
- [x] 1.6 Document the adapter's upstream field assumptions, canonical tag-path derivation and distinction from badge metadata beside the service; verify references match the fixtures and existing metadata tests still pass.

## 2. Commander-bound generation state

- [x] 2.1 Write failing sampling and store tests for uniform index selection, deduplication, default/global and restricted scope, repeated outcomes, empty/error states and independent comparison results; verify deterministic random inputs cover first and last candidates without flaky statistical tests.
- [x] 2.2 Add a focused setup-style Pinia store and draw composable with transient scope/results and loading/retry actions; verify state tests pass and commander draw randomness, History and Saved remain unchanged.
- [x] 2.3 Write race tests first, then implement abort and request-token guards for cancellation, new draws, mode/partner changes and out-of-order completion; verify stale results cannot attach to another target and prior successful results survive failed retries.

## 3. Scope dialog and result presentation

- [x] 3.1 Write failing component tests for the specified EDHREC prompt, unchecked labelled checkbox, Generate/Cancel, scope changes, loading, retry and unavailable associations; verify no generation occurs merely on opening or toggling scope.
- [x] 3.2 Implement small dialog/result components with useModalFocus, existing Tailwind/design tokens and ExternalLinkHint; verify component tests, keyboard trapping, Escape, restored focus and announced result/error states.
- [x] 3.3 Write draw integration tests first, then connect HeroStage and comparison actions through DrawView/composable; verify reveal gating, pair targeting, sparks/lone Background exclusion, colour-filtered links and external-link preferences.
- [x] 3.4 Add a concise user-facing feature description to the existing appropriate project documentation; verify it explains the default full catalogue, optional commander scope and colour-filtered link without implying the theme is saved or guaranteed to have matching decks.

## 4. Integration verification

- [x] 4.0 Update production endpoint checks, CSP, deployment checks and privacy/service documentation for user-requested theme generation; verify policy tests and build, and record the owner-provided release basis without inventing permission.

- [x] 4.1 Run npm run dev and exercise both scopes against live EDHREC, retry/cancel, partner replacement, comparison options, narrow screens and reduced motion; record actual browser network and accessibility outcomes.
- [x] 4.2 Run npm run test and npm run build; verify all checks pass, including existing metadata, History, Saved and Settings behavior, and record any upstream-only limitations separately from automated results.
- [x] 4.3 Validate this change with openspec validate theme-generator --strict; review the final diff for relative imports, Pinia composable access, no new global CSS/dependencies or persisted-state changes, and create verified local checkpoint commits per AGENTS.md.

## Workflow follow-up

- Resolve the release approval recorded in docs/legal-service-review.md before deployment; the owner has confirmed no explicit permission and described the limited fan-site scope. Completion of implementation tasks does not resolve this release decision.
