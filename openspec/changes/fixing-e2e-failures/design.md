# Design

## Context

See proposal.md for motivation. Inspection was read-only outside this change. No new E2E run was performed during planning; the ignored local `.last-run.json` reports a pass but does not establish a first-attempt reliability rate.

### Observed evidence

- [CI run 46641663736](https://github.com/kmcgarry1/randomander/actions/runs/46641663736/job/142622125388), commit `12de02f`: 82 cases, 79 passed, 2 flaky, 1 failed, 5.5 minutes. Firefox first attempts failed on a Spark control at y=-634.5 and a forced-colors outline reported as `none`; retries passed. WebKit control height was 43.119995px against 44px on both attempts. Both Node verification jobs passed.
- [CI run 46631693802](https://github.com/kmcgarry1/randomander/actions/runs/46631693802/job/142587609506), commit `f4411f0`: 76 passed, 1 flaky, 5 failed, 5.1 minutes. Failures concentrated in WebKit result evidence, including geometry and axe assertions. Different commits prevent interpreting these two runs as a controlled flake-rate comparison.
- `result-legibility.spec.ts` loops modes, widths, themes, focus checks, screenshots, and axe scans inside long tests. Most evidence runs in all five general projects because only one title pattern selects the dedicated responsive projects. `release-smoke.spec.ts` combines all three draw modes in one journey and has a large responsive case mixing backdrop, layout, and card-face checks.
- Some geometry is sampled immediately after focus or resizing. `usability.spec.ts` checks visibility then takes a single rectangle sample; visibility does not establish completion of a modal transform. The 43.12px measurement equals 44px multiplied by 0.98, matching the modal entry scale in `src/style.css`; animation sampling is a hypothesis, not a proven diagnosis.
- `upstream.ts` already intercepts external traffic and provides deferred responses, but Scryfall uses one FIFO queue independent of query intent, all EDHREC endpoints receive the same payload, and cleanup/assertions are caller-managed. Some callers omit isolation assertions. Exhaustion returns HTTP 500 and can be mistaken for an intentional application failure.
- Local Playwright reuses a server on port 4173; CI starts Vite dev with a lock bypass. A stale server is a local reproducibility risk, not an observed cause of the reviewed CI failures.
- Vitest already covers HTTP deadlines, workflow cancellation, recovery, storage, pairing, reveal gating, and component semantics. jsdom cannot replace native focus, layout, hit testing, or actual browser storage evidence.

## Goals / Non-Goals

**Goals:** Reproduce failures with a named scenario and environment; preserve browser-specific defect detection; enforce isolation centrally; separate first-attempt reliability from eventual success; keep failures small enough to diagnose from one trace.

**Non-Goals:** Replace Playwright, introduce a hosted visual service or component-test framework, weaken 44px/contrast/focus requirements, add arbitrary sleeps, broadly disable animations or assertions, or call live services. Root-text enlargement remains distinct from true browser zoom and manual assistive-technology evidence.

## Decisions

### 1. Keep the toolchain and partition by responsibility

Use the existing Vitest/Testing Library and Playwright dependencies. Organize browser tests into functional journeys, layout/accessibility assertions, and evidence captures with explicit file/project selection rather than title substring routing.

| Layer | Coverage and execution |
| --- | --- |
| Vitest | Exhaustive query, retry, deadline, cancellation, storage-envelope, and reveal-state permutations; extend existing tests where a migrated assertion lacks equivalent coverage. |
| Browser journeys | Independent Commander/Partner/Spark draws, comparison and face independence, save/reload/restore, filter handoff, error recovery, cancel/retry, theme generation, storage warning, and modal keyboard behavior on all five current desktop/phone projects for every PR and release. |
| Browser layout/accessibility | Named cases with fresh context per viewport/theme/font/state. Retain typography, 44px hit areas, focus clearance, axe, card ordering, overflow, and forced-colors checks on supported engines. Preserve existing Chromium/WebKit exact-width evidence and keep Firefox coverage for its observed focus regressions. Run as a separate required PR/release job. |
| Evidence captures | Reuse the same fixtures and cases to attach representative screenshots/measurements; full captures run for releases and on demand. Screenshot collection alone is not an assertion or a reason to duplicate entire functional journeys. |

Create an old-to-new coverage table before removing any existing case. Cover every existing unique engine/viewport/state assertion; consolidate duplicate contexts with identical effective settings. Preserve 320/375/390 narrow layouts, 768/1440 layouts, both themes, and 100%/200% root text where currently exercised, plus the 20px font evidence. Do not silently drop unsupported media emulation: document which engine supports it and retain actual keyboard/focus assertions across all engines.

Alternative: Chromium-only PR checks would reduce work but conceal exactly the Firefox/WebKit failures observed. Replacing the runner adds migration cost without fixing synchronization or coverage design.

### 2. Serve the built application with explicit ownership

Use a small cross-platform Node runner to build once per invocation, launch Playwright against `vite preview` with host 127.0.0.1 and a dedicated configurable strict port, and disable server reuse. A port collision fails with an actionable diagnostic; never kill an unrelated process or silently choose another port. Playwright owns preview startup and shutdown. Separate CI jobs each build their tested revision; the release job reuses only the build produced earlier in that same job and records its SHA.

Keep `npm run test:e2e` as the complete assertion gate, with functional/layout/evidence/stability subcommands and headed mode sharing the same configuration. Build skipping is explicit and limited to a verified same-job build. Preserve argument forwarding for single-test debugging. No production-only testing hooks or live-network bypasses.

Alternative: retaining the dev server is simpler but leaves local reuse/HMR and production-bundle differences unexplained. Preview validates the bundle, not hosting headers; existing deployment smoke remains responsible for deployed policy.

### 3. Make fixtures strict and lifecycle-managed

Extend Playwright's test fixture with per-test browser-context routing installed before navigation, explicit locale/timezone/color scheme/reduced-motion defaults, fresh storage, and scenario configuration. Preserve native storage during reload within a test; initialize seeded envelopes once rather than clearing them on every navigation.

Match Scryfall and EDHREC by method, pathname, and normalized relevant query parameters. Named expectations have explicit counts and optionality. Sequential retry responses may use an ordered queue within one matching request class; unrelated requests cannot consume that queue. Asset fixtures are deterministic. Unexpected external traffic and mock exhaustion fail with URL, scenario, and expected requests rather than synthetic application errors. Check unmet expectations automatically at teardown, including when a test fails early, without replacing the original assertion failure.

Deferred handles expose request-start and release signals, have bounded teardown, and release outstanding handlers even after cancellation. Expected aborts are recorded separately from fixture errors. Test the harness itself for out-of-order requests, extra requests, exhaustion, unmatched traffic, optional requests, and cleanup after early failure.

Control randomness only where it changes scenario identity, with per-test recorded seeds or explicit fixtures. Avoid global patches to cryptographic IDs or every clock. Use fake time primarily in existing Vitest tests; a browser deadline case advances time only after its request starts and restores the clock before unrelated rendering assertions.

Alternative: adding more queue entries or delays preserves ordering assumptions and obscures unexpected application requests.

### 4. Synchronize on the behavior being asserted

Use accessible role/name locators and thin shared actions for draw-mode selection, revealing a result, and opening panels. Each helper waits for its observable postcondition without asserting unrelated behavior. Retain a small documented test-id contract only for geometry targets with no suitable semantic locator.

For geometry, wait for the intended application state, relevant images/fonts, and finite target/ancestor transitions or animations; sample all related rectangles and styles in one browser evaluation and use bounded polling of the actual invariant. Record samples and active animation names on timeout. A readiness helper must ignore unrelated infinite decorative animations and fail explicitly if its target never settles. Do not use global network-idle, arbitrary frame counts, or fixed sleeps as readiness.

For keyboard coverage use Tab/Shift+Tab from a known starting point, not `element.focus()` as a substitute for navigation. Assert active element, focus indicator, and non-occlusion after native scrolling settles. Compute fixed-header/action boundaries from their current rectangles instead of a hard-coded y=64. Do not scroll the target into view manually when the behavior under test is automatic focus visibility.

Set theme through supported preferences/media and wait for effective styles before axe or geometry checks. Keep default reduced-motion journeys and separate normal-motion reveal/skip cases; never globally remove CSS to make a product defect disappear. Preserve exact accessibility minimums. A stable 43.12px hit area, obscured focus, or contrast failure is a real failing gate requiring a focused product fix; do not round it up or suppress the axe rule.

This follows Playwright's guidance on [isolation and web-first assertions](https://playwright.dev/docs/best-practices) and [server lifecycle configuration](https://playwright.dev/docs/test-webserver).

### 5. Measure first attempts and keep failures visible

Produce HTML plus machine-readable results containing test ID, scenario parameters, engine, revision, retry number, duration, and disposition. Retain first-failure trace/screenshot and scoped network/geometry/console diagnostics; make video opt-in for reproduction to reduce routine artifact volume. Preserve current 14-day CI and 90-day release retention.

Use zero retries locally and in stability runs. CI may retain one diagnostic retry, but a first-attempt failure still makes the gate fail through the installed Playwright flaky-test policy or a tested result-summary check. [Playwright classifies retry passes separately](https://playwright.dev/docs/test-retries); report them as flaky, not clean passes. No blanket quarantine, skipped assertions, `continue-on-error`, or increased global timeout to obtain green results.

Acceptance for the overhaul: run every required functional and layout case ten times at the same revision with zero retries and the CI worker count (initially two) on Linux, plus a single complete Windows run and a one-worker reproduction of the observed failure cases. Require zero unexpected failures, unmatched requests, or leaked deferred handlers. Publish total attempts, first-attempt failures, environment, and duration; ten repetitions are evidence, not proof of zero future flakes. Demonstrate that deliberately broken mock expectations and representative focus/geometry assertions still fail. Record before/after durations without promising a speedup from reduced coverage.

## Risks / Trade-offs

- Parameterized cases repeat setup and may increase runtime → separate jobs, bounded workers, build once per job, and remove only demonstrable duplicate coverage.
- Mock contracts can diverge from real APIs → retain service contract fixtures and payload validation; browser gating remains offline.
- Readiness polling could hide intermittent UI defects → preserve outcome thresholds, actual keyboard behavior, normal-motion coverage, and intermediate diagnostics.
- Some reviewed failures may be application defects → reproduce the specific assertion, add regression coverage first, and make only focused fixes under existing requirements. Broader product changes require a separate proposal.
- Existing docs describe 32 cases and some older EDHREC policy details, while reviewed CI ran 82 → update command/matrix documentation from actual test discovery and current runtime behavior.
- The preceding archive commit is on a separate local branch → this task starts from main as instructed, does not cherry-pick unrelated work, and preserves the active usability change's requirements. Reconcile planning paths if that archive merges before implementation.

## Migration Plan

1. Record failure classifications and the coverage mapping using the cited jobs and current source. Reproduce the three latest failure signatures with traces, animation state, and geometry samples.
2. Introduce strict fixture and runner tests before implementation; migrate a draw, storage reload, and cancellation case as pilots.
3. Split remaining journeys and evidence cases, preserving mapped coverage. Repair demonstrated product violations with focused regression tests; never reclassify them as harmless flakes.
4. Run old and new suites at the same revision for coverage comparison. Keep the old required gate until new coverage and repeatability criteria pass; replace it rather than running both permanently.
5. Wire required functional and layout jobs and the full release gate, publish stability results and update docs. Keep existing required check names where possible; any required-check rename must be coordinated with repository protection before cutover.
6. Roll back by reverting the scoped harness/CI changes and restoring the previous test selection. Do not revert unrelated product fixes. No user-data migration is involved.
