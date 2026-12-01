# Tasks

## 1. Establish the failure mechanisms

- [ ] 1.1 Inspect current CI failures alongside the two cited runs and record revision, browser, attempt, assertion, and artifact links in a concise testing note; verify which signatures remain relevant to the implementation revision.
- [ ] 1.2 Reproduce WebKit control height with zero retries and capture target/ancestor transforms plus settled dimensions; verify whether the 43.12px sample is transient or a stable violation and document the classification.
- [ ] 1.3 Reproduce Firefox Spark focus clearance and forced-colors focus with zero retries, recording active element, media state, scroll position, and atomic geometry/style samples; verify each classification against trace evidence, explicitly retaining unresolved cases.

## 2. Correct the demonstrated causes

- [ ] 2.1 Update the affected WebKit regression first, then correct its synchronization or the minimal application defect identified in 1.2; verify the original failure mechanism is detected and the corrected case passes without weakening the 44px threshold.
- [ ] 2.2 Update the affected Firefox regressions first, then correct keyboard interaction, observation timing, measured occlusion boundaries, or the demonstrated application defect; verify focus visibility and forced-colors behavior without manual scrolling or forced styling that masks a defect.
- [ ] 2.3 Split affected compound scenarios only if their coupling contributes to the failures or prevents diagnosis, and make any small fixture/configuration correction only with causal evidence; verify retained assertions and browser contexts against a before/after list, or document why no structural change is needed.
- [ ] 2.4 Update docs/testing.md with the confirmed causes and exact focused reproduction commands; verify the documented commands select the repaired cases and distinguish local evidence from CI acceptance.

## 3. Prove stability and CI recovery

- [ ] 3.1 Repeat the affected cases ten times on Linux at one fixed revision with zero retries and two workers; record total attempts, environment, and artifacts, and require zero unexplained failures. Use a one-worker comparison only if needed to resolve a concurrency hypothesis.
- [ ] 3.2 Run the full existing browser matrix on Linux with zero retries; verify all projects pass and no assertions, accessibility limits, or browser contexts were removed to obtain success. Investigate and fix any remaining failures within the same evidence-led scope.
- [ ] 3.3 Run npm run test, npm run typecheck:test, npm run build, and a dev startup check for the implementation; record successful outcomes and any environmental limitations without claiming unexecuted checks passed.
- [ ] 3.4 Once publication is authorized, inspect the normal CI workflow at the fixed revision and attach its run/report links; verify the workflow succeeds and repaired cases have no retry-only passes. Leave this task pending if remote CI cannot run.

## Workflow follow-up

- Pushing and opening a PR require separate authorization under the repository rules.
- Archive after the implementation and CI acceptance tasks are complete.
