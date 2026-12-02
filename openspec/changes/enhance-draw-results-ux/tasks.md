# Tasks

## 1. Floating UI Foundation

- [x] 1.1 Create useToast composable or Pinia toast store to manage floating notifications; verify composable can queue multiple toasts with auto-dismiss (3-4s timeout) and can be called from any component
- [x] 1.2 Add toast rendering area to DrawView.vue template with fixed positioning at center-bottom; verify toasts appear on top of content without causing layout shifts when queued vertically
- [x] 1.3 Create FloatingButtonContainer.vue wrapper component with fixed center-bottom positioning, z-order management, and safe-area inset support; verify positioning is consistent across desktop and mobile viewports
- [ ] 1.4 Test floating elements at 320px, 390px, 768px, and 1440px widths; verify buttons and toasts never overlap content or extend beyond viewport

## 2. Share Results Button (Export Feature) - Single Mode

- [x] 2.1 Install html2canvas and verify npm install succeeds
- [x] 2.2 Create ShareResultsButton.vue component with floating positioning (center-bottom anchor); verify component renders with correct z-order (above toast, below any dropdown menus)
- [x] 2.3 Add v-if="revealComplete" guard to show button only after reveal animation finishes; verify button is hidden during reveal and appears immediately after skip/completion
- [x] 2.4 Implement image capture logic using html2canvas targeting HeroStage result area; verify exported JPEG shows card artwork, name, type line, and mana identity
- [x] 2.5 Add download functionality with descriptive filename (e.g., "randomander-commander-{date}.jpg"); verify file downloads correctly as JPEG at 85% quality
- [x] 2.6 Add PNG clipboard export using Clipboard API; verify image copies to clipboard and can be pasted into messaging or image editor apps
- [x] 2.7 Add "Copied to clipboard" and download success toasts using useToast composable; verify confirmation feedback appears for each action
- [x] 2.8 Add error handling and informative toast if canvas/clipboard APIs unavailable; test on unsupported browsers and verify error message explains limitation
- [ ] 2.9 Test single-result exports: commander, partner pair, spark; verify all card layouts capture legibly and tags/badges are included if present

## 3. Share Results Button (Export Feature) - Choice Mode

- [x] 3.1 Extend ShareResultsButton to support choice mode; show button when ChoiceOptionsSection is visible (after choices load)
- [x] 3.2 Modify capture logic to target entire ChoiceOptionsSection (all choice cards in responsive grid) instead of single HeroStage card
- [x] 3.3 Verify exported JPEG reflects current viewport width (mobile exports single-column, desktop exports multi-column per responsive breakpoints)
- [x] 3.4 Test desktop (1440px) export of 4+ choice options; verify 2-column grid captures correctly and all cards remain legible
- [x] 3.5 Test mobile (390px) export of 4+ choice options; verify single-column layout captures correctly and doesn't extend beyond viewport
- [x] 3.6 Verify success/error toasts display for choice mode exports (same as single mode)

## 4. Tag/Theme Prominence

- [x] 4.1 Restyle "Generate random theme" button in HeroStage to m3-button--contained or --tonal for Material Design 3 prominence; verify styling is visually distinct and matches existing save/share buttons
- [x] 4.2 Add inline tag badge display in HeroStage below action links (only if tags exist); verify badges display with 12px+ font size per legibility spec
- [x] 4.3 Test tag display on mobile (320px, 390px) and desktop; verify no overflow, all tags readable, layout remains stable

## 5. Floating UI Coordination & Accessibility

- [x] 5.1 Verify z-order hierarchy: Share button (top) â†’ Toast (below) â†’ Content; test by opening export menu, then triggering a toast; verify menu stays on top, toast doesn't interfere with button
- [x] 5.2 Add keyboard navigation to ShareResultsButton dropdown (Arrow keys to select, Enter to confirm, Esc to close); verify all navigation works with Tab and keyboard only
- [x] 5.3 Add ARIA labels to button ("Share results") and options ("Download", "Copy"); verify screen reader announces all UI correctly
- [x] 5.4 Test focus management: when menu opens, focus first option; when toast appears, focus does not change; verify keyboard users can still navigate content
- [x] 5.5 Verify skip-reveal button is still keyboard accessible with floating UI in place; test Tab navigation through all interactive elements

## 6. Integration & Testing

- [x] 6.1 Run npm run test; verify all existing tests pass and add unit tests for ShareResultsButton and useToast composable
- [x] 6.2 Add test cases for export scenarios: single card, multiple choice options, with/without tags, copy success/failure, unsupported browser
- [ ] 6.3 Manual e2e test: draw commander â†’ skip reveal (button appears) â†’ export â†’ download/copy (toast confirms); verify smooth flow with no layout shifts
- [ ] 6.4 Manual e2e test: enter choice mode â†’ see choice options â†’ export all options â†’ verify responsive grid captures correctly
- [ ] 6.5 Test responsive layouts at all breakpoints (320px, 390px, 768px, 1440px); verify exports and floating elements work correctly at each size
- [x] 6.6 Run npm run build; verify production build succeeds with no warnings

## 7. Polish & Documentation

- [x] 7.1 Add comments to export capture logic explaining html2canvas targeting and responsive behavior
- [x] 7.2 Update component documentation for ShareResultsButton and useToast composable usage
- [x] 7.3 Review all error messages and button labels for clarity and tone; ensure they match existing randomander voice
- [ ] 7.4 Test on actual mobile device (iPhone, Android) to verify floating button positioning with notches and gesture areas

## Workflow follow-up

- Run `npm run test` and `npm run build` to verify all implementation succeeds
- Commit work frequently at logical checkpoints (after each task group completes)
- When all tasks pass, prepare for PR review and testing
- Archive the change after implementation completes and code review is approved

## Verification checkpoint ? 2026-12-02

- Full unit suite: 724 passed, 4 existing skips (59 suites). Test type checking passed.
- `npm run test:e2e -- e2e/draw-export.spec.ts --workers=2`: 19 passed across desktop Chromium/Firefox/WebKit, mobile Chromium/WebKit, and responsive Chromium/WebKit. Responsive captures exercised 320, 390, 768, and 1440px widths.
- Expanded commander/choice component coverage for PNG copy, JPEG naming, clipboard denial/unavailability, capture failures, and retry feedback. Capture fixtures now include results with and without themes.
- Added browser assertions for floating action/menu/toast bounds, vertical separation, focus retention, and unobstructed Share hit targets after downloads at all four widths.
- Production build, policy checks, and existing bundle budgets passed. No dependency manifest or lockfile changes.
- Chromium clipboard readback confirmed a nonempty PNG. The user confirmed pasting works; no external app/device names were supplied.
- Visual review of partner, Spark, and choice JPEGs showed readable artwork placeholders, names, types, and theme text. Mana symbol assets are neutral placeholders in the deterministic fixture. The user reported the exported layout is not visually appealing; layout acceptance remains unresolved.
- Pending: agree on the export layout refinement, complete visual/manual acceptance of commander and choice flows, and verify physical iPhone/Android notches and gesture areas. Automated browser checks do not substitute for physical-device testing. Remaining layout-related tasks stay open for the revised design and its verification.
