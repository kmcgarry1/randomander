# Draw result sharing

`ShareResultsButton` takes a live `target` element and a `mode` filename prefix.
DrawView mounts it only for fully revealed results and keys it by the active
draw. The live target encloses HeroStage or ChoiceOptionsSection, but the exported
composition is built separately inside html2canvas's cloned document.

The image contains a small Randomander heading, the result mode, full card
artwork, option labels for comparisons, and generated theme badges. It omits
buttons, links, price/type/color metadata, disclosures, and repeated card names.
The artwork already supplies card text and identity. The selected face of a
turnable card is preserved. The current result width and responsive grouping are
retained; cleaned content determines the height. The live page is not restyled.

Share prepares a preview before enabling Download and Copy. Download uses JPEG
at 85% quality; Copy writes PNG for browser clipboard compatibility. A blocked
clipboard still permits download. The browser fetches artwork with CORS; failure
produces a message instead of silently omitting cards. Captures are processed
locally. No screenshot service is involved.

The capture module is dynamically imported. It normalizes modern CSS colors and
SVG dimensions in html2canvas's cloned document. `buildExportLayout` reads explicit
`data-export-group`, `data-export-art`, and `data-export-theme` markers to build
static artwork groups without copying interactive or reveal-animation markup. Preview URLs are revoked on close, resize, result changes, and unmount.
Closing or replacing the draw invalidates any pending capture.

`useToast().notify(message)` adds shared transient feedback through a Pinia store;
messages expire independently after 3.5 seconds. FloatingButtonContainer renders
one ToastRegion beneath its action slot. It keeps queued messages clear of the
share/skip controls and the export menu, and respects mobile navigation and safe
area insets. It does not move focus. Permanent scroll clearance lets keyboard
users reach the last result actions above the floating UI.

The export menu focuses Download on opening. Arrow keys, Home and End move among
actions; Enter activates, Escape returns to Share results, and Tab closes the
menu and continues through the page. Toasts remain non-interactive.

Verification uses `e2e/draw-export.spec.ts`, component tests for the menu, capture
tests for formats/failures, and toast timer tests. Physical iPhone/Android safe
area checks and pasting into external messaging/editor apps require manual
verification; browser emulation is not a substitute for those checks.

## Remaining manual acceptance

Use the updated build in a secure browser context for clipboard checks. Record
the browser/device, app where pasted, and outcome alongside the change tasks.

1. Draw a commander with reveal enabled, activate Skip reveal by keyboard, open
   Share results, and inspect the clean preview. Download and copy it; confirm the
   JPEG/PNG includes the full artwork and feedback does not move the cards. Paste
   into a messaging or image-editor app and check the new composition.
2. Enable two choices in Filters, draw, and export. Inspect the preview and file
   at phone and desktop widths: every option is present, artwork is uncropped,
   and no controls or repeated card metadata appear. Confirm theme badges when
   generated. Four-option stress fixtures are covered by the browser suite.
3. On physical iPhone and Android devices, repeat in portrait/landscape with the
   browser toolbar expanded/collapsed. Check Share/Skip, menu, and stacked toasts
   against the notch, home indicator/gesture area, navigation, and result actions.

## Task 7.4: Physical device testing status (2026-12-02)

Tasks 1.4 and 6.3-6.4 are now complete with automated e2e tests verifying:
- Floating button bounds at all responsive widths (320px–1440px)
- Commander and choice export flows with correct preview/filename/feedback
- No layout shifts or content obstruction on desktop/mobile browser emulation

Task 7.4 (physical iPhone/Android safe-area verification) requires manual testing
outside the browser automation environment. Playwright Emulation provides 
viewport-level testing but cannot replicate hardware-specific features:
- Safe area insets around notches and home indicators
- Actual gesture area conflicts (swipe-back, swipe-down)
- Native browser toolbar expansion/collapse behavior

**To complete 7.4:** Test on actual devices in portrait/landscape, with toolbars
expanded and collapsed, verifying Share/Skip buttons, export menu, and stacked
toasts remain accessible and don't overlap system UI elements. Record results
with device model, browser, orientation, and toolbar state.

The user confirmed pasting worked before the clean-layout refinement. Physical
device results have not been supplied; emulated viewport results do not close
that requirement.
