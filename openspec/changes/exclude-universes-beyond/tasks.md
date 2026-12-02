# Tasks

## 1. Preference and persistence contract

- [x] 1.1 Add failing tests for default-off behavior and round trips of enabled/disabled `excludeUniversesBeyond` through preferences, History/Saved options, and recovery records; verify missing fields in supported older records default to false without dropping valid records, and malformed values follow existing decoder policy.
- [x] 1.2 Add the option to `OptionsState`, defaults, explicit persistence encoding/decoding, and recovery normalization/validation; verify the new persistence and recovery tests pass without changing storage-envelope versions or existing collection contents.
- [x] 1.3 Add tests first for snapshotting, configuration-change cancellation, stale-response rejection, and replay restoring the captured exclusion value; wire request signatures, workflow invalidation, and provenance, and verify those tests pass with History unchanged after cancelled work.
- [x] 1.4 Document the optional-field compatibility rule and effective-mode rule alongside option decoding/query construction; verify comments match the tested default and Spark retention behavior.

## 2. Constrained selection and partner paths

- [x] 2.1 Add failing store/service tests for every Commander/Partner query family with exclusion on/off, both comparison options, and Spark with the stored flag enabled; assert the full exclusion clause is present only on applicable queries and that color, legality, and popularity constraints remain intact.
- [x] 2.2 Centralize effective exclusion-clause construction and apply it to both computed queries and captured request queries; verify task 2.1 tests pass, including partner, Friends Forever, Doctor, Background, and commander-for-Background paths.
- [x] 2.3 Add failing fixtures for fixed named partners with eligible Magic-themed printings, excluded-only printings, alternate/canonical names, and quoted names; implement the constrained exact-name query path while preserving existing pair legality checks, and verify no unrestricted named endpoint is used when exclusion is effective.
- [x] 2.4 Test that an unrestricted named-cache entry cannot bypass filtered selection, no-match responses never trigger an unfiltered fallback, and retries/cancellation remain within existing workflow limits; adjust the selection/error path as needed and verify the focused service, partner-contract, and workflow-contract suites pass.
- [x] 2.5 Document why the named-partner branch differs when exclusion is effective and why Scryfall classification is authoritative; verify the documentation identifies printing eligibility rather than a name, set, or oracle-identity blacklist.

## 3. Filter controls and user feedback

- [x] 3.1 Add failing component tests for the switch beside Filters with the panel closed and mode controls collapsed, including empty/result states, helper text, immediate changes, and both summary projections; verify Spark keeps the switch visible, disabled, and checked according to the stored preference, with its explanation and no active exclusion chip.
- [x] 3.2 Implement the always-exposed switch in DrawView and the effective chip in DrawView/store summaries using existing Pinia and Tailwind patterns, without a duplicate switch in OptionsModal; verify task 3.1 tests pass, Commander/Partner keyboard operation works, and existing modal behavior is preserved.
- [x] 3.3 Add a deterministic mocked browser flow covering direct enable without opening Filters, constrained request, reload, disabled Spark state, and re-enabled Commander/Partner state; verify readable wrapping and keyboard operation at 320px and desktop width without sleeps or live upstream requests.
- [x] 3.4 Add failing recovery presentation and workflow tests for a failed draw with exclusion off followed by enabling it: verify Retry with previous filters restores off while Randomize uses on; cover partner replay and ensure unrelated storage-retry labels remain unchanged. Implement the operation-aware label/explanation and verify these tests pass, retaining cache-clearing meaning on combined recovery actions.
- [x] 3.5 Review empty-pool feedback and add concise user documentation explaining the visible toggle, default, Magic-themed equivalents, disabled Spark state, captured-filter retry versus current-filter Randomize, and unchanged collections; verify a mocked no-match response keeps exclusion enabled and presents the existing filter-adjustment or clearly labeled retry path.

## 4. Integration verification

- [x] 4.1 Run `npm run test` and `npm run typecheck:test`; verify all existing suites and new preference, named-partner, recovery, cancellation, and UI tests pass.
- [x] 4.2 Run `npm run dev` with the focused mocked browser test across the project's applicable browser projects, then `npm run build`; verify no filter bypass, unchanged Spark behavior, and passing production policy/bundle checks, recording results for review.

## Workflow follow-up

- Keep implementation commits local and scoped; do not push or open a PR without an explicit request.
- Review the finished implementation before requesting archive.

## Verification ? 2026-12-02

- `npm run test`: 59 suites passed; 719 tests passed, 4 existing skips.
- `npm run typecheck:test`: passed.
- `npm run test:e2e -- e2e/universes-beyond.spec.ts --workers=2`: all 7 applicable desktop, mobile, and 320px responsive projects passed. Playwright started `npm run dev`; upstream requests were mocked.
- `npm run build`: passed Vue type checking, Vite, production policy, and unchanged bundle budgets. Application gzip: 98.41 KiB; largest chunk: 83.67 KiB; CSS: 10.67 KiB.
- `openspec validate exclude-universes-beyond --strict`: passed.
- Initial tests demonstrated missing persistence, constrained queries, cancellation, visible control, retry wording, and empty-pool feedback before their implementation. Browser locator corrections use existing accessible mode names. Storage quota fixture now accommodates the additive persisted option while still requiring eviction of its 5 KB cache.
- Implementation commits remain local on `ai/propose-exclude-universes-beyond`; no push, PR, spec synchronization, or archive performed.
