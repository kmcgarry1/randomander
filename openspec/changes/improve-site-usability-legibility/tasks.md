# Tasks

## 1. Readable foundations (P1; U1, U9, U10)

- [ ] 1.1 Add focused browser assertions for computed typography, 44px standalone targets, and readable selected/focus states on Draw and supporting panels; verify they expose the current undersized labels before implementation.
- [ ] 1.2 Apply the typography roles and sentence-case functional labels in AppShell, shared controls, and touched view headings; verify computed sizes meet interface-legibility and enlarged root fonts reflow correctly.
- [ ] 1.3 Simplify redundant nested surfaces in Draw and Filters using existing tokens and Tailwind utilities; verify light/dark screenshots retain card prominence and measured text/control contrast meets the specification.
- [ ] 1.4 Add the typography, hit-area, and theme-check procedure to docs/testing.md; run focused accessibility/focus tests and record the passing results before the foundation checkpoint commit.

## 2. Mode and filter discovery (P1; U2, U5, U6)

- [ ] 2.1 Update Draw/Options component tests and Playwright mode-selection helpers first for Change mode, visible filter summary, immediate filter changes, Reset filters, and the Filters-to-Draw focus handoff; verify new behavior assertions fail on the old UI.
- [ ] 2.2 Implement the compact selected-mode summary, labeled Filters/count, and Change mode disclosure; remove the duplicate empty-state mode guide and verify first-draw and returning-with-filters scenarios at 320px and 390px.
- [ ] 2.3 Replace the full mode selector in OptionsModal with current-mode context and a Change mode handoff; group relevant controls, clarify Color matching, and retain normalization/Done behavior; verify updated component and browser flow tests pass for every mode.
- [ ] 2.4 Document the new mode/filter path and capture desktop/phone evidence in the implementation review; verify keyboard focus returns to the intended mode and filters remain visible when the selector is collapsed.

## 3. Readable results and card text (P1; U3, U4)

- [ ] 3.1 Extend CardRulesText and reveal-gating tests first for per-card disclosures, missing rules/images, all faces, independent option state, and reset on replacement; verify the missing integration is detected before implementation.
- [ ] 3.2 Integrate native Card text disclosures into HeroStage and ChoiceOptionsSection using the existing CardRulesText component; verify no identity is exposed before reveal and completion, Skip reveal, and reduced-motion paths produce equivalent results.
- [ ] 3.3 Move HeroStage result identity before artwork, associate facts with each card, and stack phone pair/spark groups; verify 320/390px long-name fixtures and 1440px mixed comparisons preserve complete images, option alignment, and independent face controls.
- [ ] 3.4 Clarify result action grouping and mobile scroll clearance without adding fixed UI; verify Save, eligible partner actions, theme generation, links, and disclosures remain reachable by keyboard above the fixed draw/navigation area.
- [ ] 3.5 Document result-reading and image-failure checks in docs/testing.md and attach representative screenshots; run relevant reveal, pairing, preference, and browser tests before the core-flow checkpoint commit.

## 4. Collections and panel navigation (P2; U7, U8)

- [ ] 4.1 Extend CollectionSafety and ModalFocus tests first for complete similar-prefix names, target-specific View pull labels, focus transfer to restored results, and close controls on scrolled panels; verify failures establish the new behavior.
- [ ] 4.2 Update History and Saved entry hierarchy and restore labels without altering store persistence; verify paired/comparison grouping, empty guidance, 40-entry capacity consent, clear confirmations, and no fresh random draw or duplicate entry on View pull.
- [ ] 4.3 Add the focused SupportPanel header slot and adapt History/Saved/Settings headers with a single sticky Close action; verify non-panel rendering, Escape, nested dialogs, invoking-control focus restoration, and preserved underlying draws.
- [ ] 4.4 Capture long-collection and scrolled-settings evidence and document the focus handoff checks; run collection/modal tests and browser checks before the supporting-navigation checkpoint commit.

## 5. Settings, themes, and recovery presentation (P2; U10)

- [ ] 5.1 Apply concise effect-first descriptions and readable sizing to Settings, theme scope/results, loading, error hints, and persistence feedback; verify all controls retain their previous effects and measured contrast includes opacity.
- [ ] 5.2 Update user-facing text assertions where needed and verify ThemeGenerator, DrawRecovery, LoadingOverlay, and persistence tests pass; capture theme failure/retry, cancellation, and storage-warning screenshots in light/dark themes.
- [ ] 5.3 Document representative feedback states and preference combinations in docs/testing.md; verify external-link hiding, price-provider selection, reduced motion, and reduced transparency remain effective before committing this increment.

## 6. Integrated acceptance

- [ ] 6.1 Run the changed Playwright scenarios across available Chromium, Firefox, and WebKit projects with existing mocked upstream and axe tooling; verify no new accessibility findings, no unexpected outbound requests, and all specification scenarios pass.
- [ ] 6.2 Review representative states at 320, 390, 768, and 1440px in light/dark themes; manually verify 200 percent browser zoom, enlarged default text, reduced motion, forced colors, and keyboard/screen-reader reading order; record actual results and any unavailable environment checks explicitly.
- [ ] 6.3 Run npm run dev, npm run test, npm run build, and the applicable e2e suite; verify successful startup, passing tests, production policy and bundle checks, then record final evidence and remaining limitations in the implementation review.
- [ ] 6.4 Check the final diff against the four delta specifications and the preserved commander-comparison requirements; verify no unintended storage/API changes, dependency additions, unrelated edits, or unreviewed global style expansion before the final local checkpoint commit.

## Workflow follow-up

- After implementation review, use the task script in design.md with representative players and record completion, hesitation, and wrong turns; prioritize further refinements from observed difficulties.
- Request archive explicitly when implementation and review are complete. Deployment, pushing, and opening a PR are separate actions requiring the user's request.
