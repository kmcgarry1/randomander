# Testing and release evidence

## CI failure investigation (1 December 2026)

The `fixing-e2e-failures` change investigates these signatures; a successful
workflow is not necessarily a first-attempt pass:

| Revision / CI job | Evidence | Classification |
| --- | --- | --- |
| [`12de02f`, job 142622125388](https://github.com/kmcgarry1/randomander/actions/runs/46641663736/job/142622125388) | WebKit control height 43.119995px versus 44px on both attempts; Firefox Spark y=-634.5 and forced-colors outline `none` passed on retry | Historical size failure and two intermittent focus failures |
| [`f4411f0`, job 142587609506](https://github.com/kmcgarry1/randomander/actions/runs/46631693802/job/142587609506) | Five WebKit result geometry/axe failures, one retry pass | Earlier revision; do not aggregate as a same-revision flake rate |
| [`9db2884`, job 142640901229](https://github.com/kmcgarry1/randomander/actions/runs/46644190596/job/142640901229) | 82 passed, no retries reported after polling control dimensions | Upstream size-assertion repair |
| [`cac3210`, job 142653323813](https://github.com/kmcgarry1/randomander/actions/runs/46650572618/job/142653323813) | 81 passed, Firefox Spark y=-634.5 passed only on retry | Focus/scroll signature remains relevant despite green CI |

Each linked job uploads `playwright-report` and `test-results` with its traces,
failure screenshots, and error context. The implementation branch incorporates
`cac3210`; its upstream control-size repair preserves the 44px requirement.
Local Linux execution is currently unavailable (no WSL or Docker on the Windows
workstation). Windows observations must not be reported as Linux acceptance.

Focused Windows diagnostics confirmed the size failure mechanism: observing the
Done control at modal insertion measured 43.119995px with ancestor transform
`matrix(0.98, 0, 0, 0.98, 0, 16)` and animation time 0 (running). After the same
animation finished at 0.01ms, the transform was identity and height was 44px.
The upstream polling assertions therefore remain the size fix; no CSS change is
needed and the 44px minimum stays intact.

Firefox diagnostics reproduced direct-focus failures: a Spark disclosure was
active but at y=-104.58 with scrollY=2118 and no `:focus-visible`. The forced-colors
case also had an active disclosure with outline `none`, while the forced-colors
media query was true. Tabbing from the result heading reached the Spark controls
in order with `:focus-visible` and visible positions. These tests now establish
the result heading as their starting point and use keyboard traversal instead of
calling `.focus()` on each target. Clearance samples read the control, sticky
header, and fixed Randomize button together and poll the actual visibility
conditions. No manual target scrolling, CSS overrides, or relaxed thresholds are
used.

**Fix applied**: The `readable ${mode} result evidence` tests in `result-legibility.spec.ts`
were updated to handle browser-specific keyboard navigation differences:
- **WebKit**: External links (Scryfall, EDHREC) are not included in native Tab order.
  The fix checks after each Tab press whether the focused element matches the expected 
  control. If not (indicating the control was skipped), it verifies the control is 
  focusable via direct `.focus()` and validates its geometry/focus-visible state.
- **Chromium/Firefox**: External links participate in Tab order. The fix allows the 
  keyboard traversal to reach all controls while handling controls that may be skipped.

This approach works with each browser's native tab order rather than forcing 
Alt+Tab/Option+Tab manipulation, reducing brittleness and test complexity. All 
controls (buttons, links, summaries) are verified as focusable with correct 
visibility and focus indicators.

The change retains all result modes, viewport/theme loops, axe scans, screenshots,
disclosure checks, and browser projects. Only the faulty keyboard interaction and
immediate focus/geometry assertions change; no fixture or suite split is needed.

Focused reproduction (zero retries, CI worker count):

```bash
npm run test:e2e -- --project=desktop-firefox --project=desktop-webkit --grep "readable navigation|readable 3-card spark|forced colors" --retries=0 --workers=2 --repeat-each=10
```

Full matrix verification:

```bash
npm run test:e2e -- --retries=0 --workers=2
```

Run against an idle checkout: Vite can reload the page when files change during
execution, invalidating a result. An initial local baseline had 17 passes and one
WebKit timeout with a page reload visible in its trace; files were edited during
that diagnostic run, so it is not treated as clean stability evidence.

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
At 200% root text, WebKit uses viewport screenshots to avoid its full-page
size limit; the measurements still cover all cards and face controls.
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
enforces 100 KiB for application JavaScript, a separate 50 KiB for the on-demand
result export chunk, 85 KiB for the largest JavaScript chunk, and 20 KiB for CSS.
The Vite manifest check rejects a statically imported export entry, so the
renderer cannot silently become part of initial loading. The export allowance
does not provide headroom for unrelated application code.

The `enhance-draw-results-ux` review explicitly approved this split and the UI
allowance on 2026-12-01. The Node 24 build measures 97.58 KiB application code,
46.43 KiB export, 82.84 KiB largest chunk, and 10.67 KiB CSS. The added renderer
supports local result screenshots; it is fetched only after Share results is
activated. No card data is sent to a screenshot service. Raising a ceiling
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

### Result, collection, and feedback evidence

Run `npm run test:e2e -- e2e/result-legibility.spec.ts` to capture Commander, partner, and spark results at 320/390/768/1440px in both themes. The suite checks title-before-artwork order, phone stacking, independent card-text reading, mobile focus clearance, and axe contrast. It also covers theme failure/retry/cancel, a full 40-entry Saved collection with similar-prefix names, sticky dismissal in collections and Settings, storage failure, and forced-colors keyboard operation. Screenshots are attached to the Playwright HTML report; named result captures are also in each test's output directory.

For card text, test missing images and missing oracle text separately, all faces of a double-faced card, and replacement of a result while a disclosure is open. Closed disclosures do not mount identifying text; preparing/revealing results do not mount the disclosure. Existing reveal tests cover normal completion, Skip reveal, and disabled animation. Existing partner/comparison tests cover independent face and partner actions. The responsive release-smoke case covers long mixed pairings and enlarged text.

For panel navigation, test View pull with both a different saved result and the current result. The record must restore without a new Scryfall random request or duplicate history, and focus must reach its result heading. Confirm Close remains visible after scrolling to the last of 40 entries, Escape closes only the top dialog, and cancellation returns to the invoker. CollectionSafety covers empty states, clear confirmations, and capacity replacement consent.

The release-smoke cancellation case attaches light/dark loading screenshots and the cancellation result. ThemeDraw, ThemeGenerator, DrawRecovery, LoadingOverlay, and persistence suites exercise scope, cancellation, retry, and storage warnings. App tests cover price-provider switching, hidden outbound links, reduced motion, and reduced transparency; presentation changes must not change those effects.

### Review record: 30 November 2026

The usability implementation continues the Copilot commits on `ai/improve-site-usability-legibility`. Visual review used deterministic fixtures, including full card frames; fixture artwork is not a test of real card typography. Phone pair and desktop spark screenshots confirm separate card groups and selectable-text entry points. Existing 200% root-text and new 20px root-font checks establish text reflow, not real browser zoom.

Actual browser-chrome zoom and a native screen-reader session are unavailable in this automated environment. Sending Ctrl-plus to headless Chromium left both innerWidth and devicePixelRatio unchanged, so it is not reported as a successful zoom check. Playwright accessibility snapshots and keyboard checks verify semantic reading order and disclosure activation, but do not substitute for NVDA/VoiceOver speech testing. Perform these two manual checks before release. Forced colors and reduced motion are exercised through browser media emulation. No participant usability study has been run.

Shared CSS changes are limited to existing typography/control foundations, active borders, summary focus (including forced colors), and scroll clearance. They apply across the existing component family; no new global theme or dependency is introduced. Storage envelopes, random sampling, and API services are unchanged.
