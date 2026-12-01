# Tasks

## 1. Failure evidence and coverage baseline

- [ ] 1.1 Add a failure inventory to docs/testing.md for the two CI jobs cited in design.md, distinguishing retry-pass flakes, persistent assertions, and unproven hypotheses; verify each entry includes revision, engine, test, signature, and evidence URL.
- [ ] 1.2 Reproduce WebKit control height, Firefox Spark focus clearance, and Firefox forced-colors focus with zero retries and captured animation/geometry/active-element evidence; verify each has a confirmed classification or an explicitly recorded non-reproduction with commands and attempt counts.
- [ ] 1.3 Map every current unique test assertion and engine/viewport/theme/font context to its new browser or existing Vitest owner; verify Playwright test discovery agrees with the inventory and no accessibility or comparison requirement loses coverage.

## 2. Owned production-build runner

- [ ] 2.1 Write failing runner tests for build failure propagation, port collision, argument forwarding, child-process cleanup, and explicit same-job build reuse; verify the tests distinguish these failure modes before implementing the runner.
- [ ] 2.2 Implement the cross-platform runner and Playwright preview configuration with strict port binding and no implicit server reuse; verify a smoke case uses the built bundle and a deliberately occupied port fails without terminating the unrelated process.
- [ ] 2.3 Add complete, functional, layout, evidence, stability, and headed command selection in package.json; document them in README.md and docs/testing.md and verify listed commands discover the intended cases and forward a single-test filter.

## 3. Strict per-test fixtures

- [ ] 3.1 Write fixture regression tests for normalized request matching, reordered independent requests, ordered retries, unexpected traffic, exhausted responses, and unused required versus optional responses; verify each deliberately invalid scenario produces its named fixture failure.
- [ ] 3.2 Implement shared context routing and scenario builders with deterministic local assets and automatic teardown assertions; verify pilot Commander and save/reload/restore cases pass and reload preserves storage within a test while a new test starts clean.
- [ ] 3.3 Add deferred request-start/release lifecycle tests before implementing bounded cancellation and early-failure cleanup; verify outstanding handlers cannot hang teardown and cleanup diagnostics preserve the original failure.
- [ ] 3.4 Document fixture ownership, query matching, storage seeding, and narrowly scoped clock/seed controls in the fixture README; verify deadline and cancel/retry pilots pass without external traffic or implicit response-queue consumption.

## 4. Focused journeys and reliable browser assertions

- [ ] 4.1 Add readiness-helper regression cases for finite ancestor transforms, unrelated infinite animations, theme changes, and permanently invalid geometry; implement bounded atomic measurement helpers and verify transient states settle while genuine violations still fail.
- [ ] 4.2 Split the combined draw flow into independent Commander, Partner, and Spark journeys and migrate comparison/face controls and filter handoff; verify all five functional projects exercise the mapped behavior through semantic locators and observable postconditions.
- [ ] 4.3 Migrate persistence, modal keyboard navigation, recovery, cancellation, theme generation, and storage-warning journeys; verify per-test isolation and native keyboard/storage behavior across the five functional projects.
- [ ] 4.4 Split viewport/theme/font/state loops into independently named layout/accessibility cases using real keyboard traversal and measured occlusion boundaries; verify test discovery and the coverage map retain all existing unique contexts, including Firefox regressions and narrow Chromium/WebKit evidence.
- [ ] 4.5 Reproduce any remaining stable accessibility violation, add a focused regression test first, and make the minimal product fix under existing requirements; verify 44px, contrast, overflow, and focus assertions pass without relaxed limits, axe exclusions, or manual scrolling that masks focus defects. Record evidence if no product fix is needed.
- [ ] 4.6 Consolidate duplicate timing/domain permutations into their existing Vitest owners only after proving equivalent coverage, retaining browser recovery and normal-motion reveal/skip cases; verify the mapped Vitest tests and browser cases pass before removing duplicate assertions.
- [ ] 4.7 Update docs/testing.md and docs/architecture.md to describe the actual layer and browser matrix, screenshot evidence, media-emulation limits, and manual zoom/assistive-technology obligations; verify every documented behavior has a mapped automated or manual owner.

## 5. CI reporting and gate transition

- [ ] 5.1 Add tests for first-pass, retry-pass, persistent-failure, interrupted, and empty result summaries; implement structured reporting and a gate that fails on first-attempt failures, then verify synthetic retry-pass results cannot produce a clean exit.
- [ ] 5.2 Configure first-failure traces/screenshots and scoped request/geometry diagnostics, with opt-in video; verify a deliberate failure attaches the scenario, environment, revision, request expectations, and measurements without losing the original error.
- [ ] 5.3 Add separate functional and layout execution plus on-demand evidence/stability execution in CI, keeping existing required gates until acceptance; verify workflow selection has no empty or silently excluded suite and all five functional projects remain represented.
- [ ] 5.4 Update release workflow to require the complete assertion matrix and full evidence from its same-revision production build; verify failures block release creation and artifact retention remains 14 days for CI and 90 days for releases.
- [ ] 5.5 Document local reproduction, result classification, diagnostic retries, and rollback in docs/troubleshooting.md; verify the commands reproduce a named failed scenario and identify how required-check names remain enforced at cutover.

## 6. Integration acceptance and cutover

- [ ] 6.1 Run old and new selections at the same revision and reconcile the coverage table; verify every original unique behavior/context has a passing replacement or a documented unresolved product defect that blocks cutover.
- [ ] 6.2 Run each required functional/layout case ten times on Linux with zero retries and two workers, a complete Windows run, and the three observed failure cases with one worker; deliver an acceptance record with commands, revisions, environments, attempts, first-attempt failures, durations, and artifact links. Require zero unexpected failures or fixture leaks.
- [ ] 6.3 Verify representative deliberately broken network, focus, and geometry cases still fail, then run npm run test, npm run typecheck:test, npm run build, the complete E2E command, and a dev startup smoke; record gate outcomes and resolve failures before declaring implementation complete.
- [ ] 6.4 Replace the old required selection only after the coverage and stability record passes; verify CI and release remain blocking, required-check configuration matches the resulting jobs, and the documented rollback restores the old selection without undoing unrelated product changes.
