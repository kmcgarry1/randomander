# Design

## Context

The user's confirmed goal is resolving CI failures. This design prioritizes the observed failures rather than committing to a testing-architecture overhaul. No new E2E execution has occurred during planning.

### Evidence already inspected

- [CI run 46641663736](https://github.com/kmcgarry1/randomander/actions/runs/46641663736/job/142622125388), revision `12de02f`: 79 passed, 2 flaky, 1 failed across 82 cases. Firefox Spark focus clearance sampled y=-634.5; forced-colors focus sampled outline `none`. Both passed on retry. WebKit control height measured 43.119995px against 44px on both attempts. Both Node verification jobs passed.
- [CI run 46631693802](https://github.com/kmcgarry1/randomander/actions/runs/46631693802/job/142587609506), revision `f4411f0`: 76 passed, 1 flaky, 5 failed, concentrated in WebKit result geometry and axe checks. These runs used different revisions and do not establish a controlled flake rate.
- `usability.spec.ts` takes an immediate rectangle sample after visibility. The observed 43.12px equals 44px multiplied by the 0.98 modal entry scale in `src/style.css`. Sampling during animation is a hypothesis; repeated failure alone does not establish whether the defect is in the test or UI.
- `result-legibility.spec.ts` combines viewport/theme loops with focus, geometry, screenshots, and axe checks. Some geometry is read immediately after resizing or programmatic focus. The test uses a fixed y=64 boundary.
- The suite already mocks upstream dependencies. FIFO routing and local server reuse are potential risks, but neither was established as a cause of the reviewed CI failures.

## Goals / Non-Goals

**Goals:** Resolve the identified CI failures, distinguish incorrect test observations from genuine product defects, preserve coverage, and demonstrate repeatability in the CI environment.

**Non-Goals:** A new runner, production-server migration, fixture framework, suite-wide restructuring, reporting service, browser-matrix reduction, stricter retry policy, or new application requirements. Broader infrastructure changes need causal evidence and a separately agreed scope.

## Decisions

### 1. Diagnose the known failures first

Begin with the current relevant CI failure logs and record the tested revision, engine, attempt, assertion, and artifacts. Compare current source with the cited revisions before reproducing; an older signature may already have changed.

Reproduce the WebKit target-size case and Firefox Spark/forced-colors cases with existing Playwright commands, zero retries, and two workers as in CI. Capture target and ancestor transforms/animations, related rectangles in one sample, active element, effective styles, and scrolling state. Use a one-worker run only to investigate a suspected concurrency effect.

Classify each signature as a test defect, product defect, environment/fixture defect, or unresolved. If it cannot be reproduced, retain that uncertainty and inspect CI traces; do not mark it fixed based on one passing local run. Broaden investigation only to failures that remain in the full matrix.

Alternative: rebuilding the harness first would delay addressing the known failures without proving that the harness caused them.

### 2. Make the smallest correction supported by evidence

For test timing defects, wait for the intended application state and bounded completion of relevant finite transitions, then poll the actual invariant. Sample related geometry atomically. Avoid fixed sleeps, global network-idle, arbitrary frame counts, and blanket animation suppression.

For keyboard claims, exercise Tab/Shift+Tab from a known starting point and assert native focus, visibility, and non-occlusion after scrolling settles. Use actual fixed-element bounds where the assertion currently assumes y=64. Do not manually scroll a target into view when testing whether focus brings it into view.

For forced colors, check the engine's effective media state and the actual focus-indicator contract. Establish whether the test is asserting an implementation detail or a genuine missing indicator before adjusting the assertion. For axe failures, inspect the reported rule and affected element after the intended theme settles.

A stable undersized control, obscured focus, or inadequate contrast requires a focused application fix. Keep the 44px minimum and existing contrast/focus requirements. Do not round away failures, exclude affected elements, weaken rules, or use retries to claim repair. Write or update the focused regression test before application code.

Split an affected test into independent cases only when scenario coupling causes the issue or obstructs diagnosis. Preserve a small before/after list of its assertions and browser contexts. Unrelated tests stay in place.

### 3. Preserve the existing CI contract

Keep the existing Playwright runner, commands, required checks, browser projects, release workflow, artifacts, and retry policy. Zero-retry runs are a verification method for this repair, not a new permanent gate policy.

A fixture, server, or configuration correction is justified only by a demonstrated failure mechanism. Record that mechanism and a targeted regression check. Broad replacement of infrastructure remains outside this change unless separately agreed.

### 4. Verify the repair in stages

1. Show that each focused regression detects the original failure mechanism. For a test-timing fix, demonstrate the transient versus settled state; for a product fix, show the preserved behavioral assertion failing before and passing after.
2. Run the affected cases ten times at the same fixed revision with zero retries and the CI worker count on Linux. Require zero unexplained failures. This is bounded evidence, not proof that future flakes are impossible.
3. Run the complete existing Playwright matrix once with zero retries on Linux. Resolve any remaining failures before declaring CI repaired; keep existing browser, viewport, accessibility, and mock-network coverage.
4. Run relevant Vitest checks, test type-checking, the production build, and the repository-required dev startup check for implementation changes.
5. Confirm the normal CI workflow succeeds at the fixed revision and inspect its browser report for retry-only passes in the repaired cases. A green local run alone is not CI acceptance.

Use existing reports and traces. Record commands, revision, environment, attempt counts, and outcomes in a concise testing note. If remote CI cannot run because the branch has not been published or approval is required, report local verification separately and leave remote acceptance pending. This plan does not authorize pushing or opening a PR.

## Risks / Trade-offs

- A non-reproducing local run can hide a Linux-specific defect -> reproduce on the CI environment and inspect retained traces.
- Bounded polling can conceal a genuine behavioral failure if it forces state -> observe the actual user interaction without manually repairing scroll, focus, or CSS.
- The three known signatures may not cover newer failures -> inspect current CI results and use the full matrix as the final check.
- Narrow fixes leave unrelated harness weaknesses -> defer them unless evidence connects them to a failure.
- Existing usability requirements may move from the active change into the archive before implementation -> resolve their current location and preserve their substance.

## Migration Plan

Apply focused test and, where needed, product fixes on the existing change branch. No gate migration or user-data migration is needed. Publish only when authorized, then inspect the resulting CI run. Rollback consists of reverting the specific regression-causing fix, without reverting unrelated work or weakening the checks.
