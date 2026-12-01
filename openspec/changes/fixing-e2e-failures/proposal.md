# Proposal

## Why

Recurring E2E failures disrupt CI and make its results difficult to trust. The goal is to resolve the observed failures with evidence-backed fixes while retaining detection of real accessibility and application defects.

## What Changes

- Reproduce and classify the observed WebKit control-height and Firefox focus/scroll failures against the relevant revision and CI environment.
- Correct test synchronization or assertions where they measure transient state or simulate the wrong interaction.
- Fix demonstrated application defects under existing requirements, with focused regression coverage.
- Split only affected compound tests where shared state or scenario coupling contributes to failures or prevents useful diagnosis.
- Repeat affected cases without retries, then verify the complete existing browser matrix and actual CI results.
- Retain current browser coverage, accessibility thresholds, mock-only networking, release gates, and CI retry policy.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Existing behavior contracts remain authoritative. The existing `skip_specs: true` declaration remains appropriate for test corrections and repairs that restore conformance to those contracts.

## Impact

Expected edits during implementation are concentrated in `e2e/usability.spec.ts`, `e2e/result-legibility.spec.ts`, and the specific application components/styles implicated by reproduction. Existing fixtures or configuration may receive small corrections only when evidence identifies them as a cause.

A custom runner, production-preview migration, broad fixture replacement, suite-wide reorganization, new reporting infrastructure, and stricter retry policy are deferred. They are not prerequisites for completion. No dependencies or product requirements are changed by this plan.
