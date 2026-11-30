# Testing and release evidence

Randomander uses two complementary automated suites. Vitest exercises domain,
state, component, persistence, and integration contracts in jsdom. Playwright
exercises release-critical journeys in real browser engines against deterministic
mocked Scryfall responses; the internal EDHREC adapter is exercised only by
test-mode unit/integration contracts because public builds are link-only.

## Local commands

Install the locked dependencies before running the gates:

```bash
npm ci
npm run test
npm run typecheck:test
npm run test:coverage
npm run build
```

Install the browser engines once, then run the real-browser suite:

```bash
npx playwright install chromium firefox webkit
npm run test:e2e
```

`npm run test:e2e:headed` is useful when debugging locally. A single project or
test can be selected with Playwright arguments, for example:

```bash
npm run test:e2e -- --project=desktop-chromium --grep "keyboard focus"
```

## Browser release matrix

The Playwright configuration runs the core release smoke flows in five
compatibility projects and the dedicated layout stress flow in two exact-width
projects:

| Project | Engine and viewport |
| --- | --- |
| `desktop-chromium` | Current Playwright Chromium, desktop Chrome profile |
| `desktop-firefox` | Current Playwright Firefox, desktop Firefox profile |
| `desktop-webkit` | Current Playwright WebKit, desktop Safari profile |
| `mobile-chromium` | Chromium with a Pixel 7 viewport, touch, and user agent |
| `mobile-webkit` | WebKit with an iPhone 13 viewport, touch, and user agent |
| `responsive-chromium` | Chromium exact-width evidence at 320/375/390 CSS px and 100%/200% root text |
| `responsive-webkit` | WebKit exact-width evidence at 320/375/390 CSS px and 100%/200% root text |

The smoke suite covers Commander, Partner pair, and 3-card Spark draws; choice
completion; independent double-faced-card controls; save, reload, and restore in
native Web Storage; keyboard modal focus containment and restoration; automated
WCAG A/AA axe scans; timeout and HTTP-failure recovery; and cancellation followed
by a successful retry. The two responsive-evidence projects also stress long
unbroken pair names and a modal double-faced card, measure document/card/control
bounds, exercise both card faces, and attach screenshots and JSON measurements.
They verify that standard, simplified, and disabled ambient backdrops use only
local CSS gradients and trigger no external asset request.

Browser emulation is not a substitute for release-candidate checks on physical
iOS Safari and Android Chrome, or for keyboard and screen-reader checks with
VoiceOver, NVDA, and TalkBack. Record those manual results in the release
checklist.

## Mock-only upstream contract

E2E must never depend on live Scryfall, EDHREC, font, image, analytics, or other
external services. `e2e/fixtures/upstream.ts` installs a catch-all route before
navigation, fulfills the expected hosts from deterministic fixtures, and aborts
any unrecognized external request. Every test also asserts that the unexpected
request list is empty and, for draw tests, that the planned Scryfall response
queue was consumed as expected.

This contract keeps the suite repeatable and prevents CI from adding traffic to
public APIs. Live integration availability belongs in deployment smoke checks,
not in the browser test suite. The public browser flows also prove that no
automated EDHREC, font, image-backdrop, analytics, or unrecognized external
request escapes the fixture.

## Risk-based coverage policy

Coverage is intentionally scoped to the release-critical orchestration and data
boundary: `src/stores/**/*.ts`, `src/services/**/*.ts`, and the cache,
operational-metrics, Scryfall-domain, and storage helpers under `src/lib/`. The
final local Node 24 candidate measured 88.95% statements, 82.98% branches,
94.89% functions, and 88.95% lines across 33 files / 274 tests.
CI enforces these floors:

| Metric | Required minimum |
| --- | ---: |
| Statements | 85% |
| Branches | 80% |
| Functions | 88% |
| Lines | 85% |

Threshold changes should normally raise the floor. Lowering a threshold requires
explicit QA/release review and a rationale in the pull request; it must not be an
incidental response to a failing gate.

The risk-focused suite includes these contracts:

| Risk | Primary automated evidence |
| --- | --- |
| Result snapshot immutability and provenance | `stores/randomander.test.ts`, `stores/workflowContracts.test.ts` |
| Persisted state, corruption/quota recovery, partition migration/reconciliation, and cache budgets | `lib/storage.test.ts`, `lib/cache.test.ts`, `stores/persistenceDecode.test.ts`, `stores/persistenceCoordinator.test.ts`, `stores/randomander.test.ts`, service cache tests |
| Commander, Partner, Spark, and choice behavior | `App.test.ts`, `stores/workflowContracts.test.ts`, Playwright release smoke |
| Pair legality and partner/background invariants | `lib/partnerAndEdhrecContracts.test.ts`, `stores/partnerContracts.test.ts` |
| Color, popularity, choice, and Spark filter combinations | `App.test.ts` and Scryfall-domain contract tests |
| Shared request budgets, deadlines, cancellation, and late-result suppression | `stores/workflowContracts.test.ts` |
| Ranked-search page/index boundary sampling | `services/scryfall.test.ts` |
| Rate-limit, CORS, timeout, HTTP error, retry, and recovery behavior | service tests, `DrawRecovery.test.ts`, Playwright release smoke |
| Bounded operational counters, redacted diagnostic snapshots, and draw classification | `lib/operationalMetrics.test.ts`, `lib/drawOutcomeMetrics.test.ts`, store workflow contracts |

`npm run typecheck:test` separately compiles test sources, E2E fixtures, and test
configuration so type errors outside the production TypeScript project cannot
silently reach CI.

## Bundle budget

`npm run build` finishes by measuring the generated assets with gzip level 9. It
enforces a 90 KiB ceiling for total JavaScript, 75 KiB for the largest JavaScript
chunk, and 20 KiB for total CSS. On the final local snapshot, Node 22 and Node 24
both report 85.38 KiB total JavaScript across nine chunks, 69.49 KiB for the
largest chunk, and 9.88 KiB CSS. Raising a ceiling
requires explicit performance/release review and a pull-request rationale; it
must not be an incidental response to a failed build.

## CI artifacts

CI runs unit tests, test-source type-checking, coverage, and production builds on
the supported Node matrix. Coverage is generated on Node 24 and uploaded as the
`coverage-node-24` artifact. The E2E job installs Chromium, Firefox, and WebKit,
runs the full matrix, and always uploads `playwright-report` and `test-results`.
Artifacts are retained for 14 days.

The tag-triggered release workflow first requires a clean Node 22 install,
unit-test, test-typecheck, and build gate. Its Node 24 release job repeats the
coverage and browser gates and retains their tag-specific evidence for 90 days
before a draft release can be assembled.

Playwright keeps a screenshot, trace, and video for failed tests. Axe JSON results
are attached to the relevant test in the Playwright report. Locally generated
`coverage/`, `playwright-report/`, and `test-results/` directories are ignored by
Git.

## Usability and legibility checks

Run `npm run test:e2e -- e2e/usability.spec.ts e2e/legibility-evidence.spec.ts` for computed control typography, minimum 44px targets, focus visibility, axe scans, and responsive screenshots. Evidence is written to Playwright's test-results directory. Review light/dark images at 320, 390, 768, and 1440px and with an enlarged root font. Resizing a viewport is not a substitute for manually testing 200% browser zoom.

Use at least 16px body/rules text, 14px essential labels/hints, and 12px supplementary metadata at the default root font. Verify actual composited text contrast (4.5:1) and active boundaries/focus (3:1), including opacity. Decorative borders are excluded. Keep standalone actions at least 44 by 44 CSS pixels and check that fixed mobile UI never prevents scrolling a focused control fully into view.

Draw mode selection now lives in Draw. On compact screens use Change mode; Filters identifies the current mode and returns focus to its selected button through Change mode. Filters apply immediately; Done closes and Reset filters restores defaults. Confirm the Active filters summary stays visible while mode controls are collapsed. The mode browser smoke test exercises Commander, Partner pair, and 3-card spark through this handoff.
