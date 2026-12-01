# Proposal

## Why

Browser checks frequently interrupt delivery and mix intermittent timing failures with persistent accessibility failures. Recent CI evidence shows both kinds; an overhaul should make failures reproducible and actionable while retaining the browser coverage that catches real defects.

## What Changes

- Keep Playwright and Vitest, but assign each behavior to its appropriate layer: domain and timing permutations in Vitest, compact user journeys in Playwright, and independently parameterized layout/accessibility evidence in dedicated browser suites.
- Run browser gates against a fresh production build served by a dedicated, strictly bound preview server. Stop implicitly reusing developer servers.
- Consolidate setup into per-test fixtures with explicit request matching, deterministic assets and state, bounded deferred-response cleanup, and automatic network-contract verification.
- Replace immediate geometry/style samples and multi-scenario loops with observable readiness checks, atomic measurements, real keyboard navigation, and independently reported cases.
- Retain desktop Chromium/Firefox/WebKit and mobile Chromium/WebKit functional coverage. Separate expensive evidence collection from functional checks without making accessibility assertions optional.
- Add structured first-attempt results, failure classification, and a repeatability gate. Retries collect diagnostic evidence and do not convert flaky failures into a clean gate.
- Preserve existing accessibility limits, responsive coverage, production policy, persistence behavior, and release gates. Confirmed product defects remain blockers and receive focused fixes under their existing requirements.

## Capabilities

### New Capabilities

None. This change reorganizes test tooling and delivery evidence, not application behavior.

### Modified Capabilities

None. `skip_specs: true` explicitly omits delta specs. Existing comparison and usability contracts remain authoritative; a test failure does not authorize weakening them.

## Impact

Primary areas: `playwright.config.ts`, `e2e/fixtures/upstream.ts`, the four current E2E spec files, `package.json`, test tooling scripts, `.github/workflows/ci.yaml`, `.github/workflows/release.yaml`, and testing/troubleshooting documentation. Existing Vitest service, store, component, and accessibility tests provide the lower-level coverage base.

No framework replacement, new heavy dependency, live-service testing, new product feature, or broad application refactor is proposed. Any minimal application fixes must address a reproduced violation of an existing contract and carry regression coverage. This proposal itself changes planning files only.
