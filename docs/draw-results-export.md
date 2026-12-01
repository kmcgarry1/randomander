# Draw result sharing

`ShareResultsButton` takes a live `target` element and a `mode` filename prefix.
DrawView mounts it only for fully revealed results and keys it by the active
draw. The target encloses either HeroStage or the complete ChoiceOptionsSection.
Its width and the current viewport are retained during capture, including all
rows of a comparison grid. Generated theme badges remain in the image.

Share prepares a preview before enabling Download and Copy. Download uses JPEG
at 85% quality; Copy writes PNG for browser clipboard compatibility. A blocked
clipboard still permits download. The browser fetches artwork with CORS; failure
produces a message instead of silently omitting cards. Captures are processed
locally. No screenshot service is involved.

The capture module is dynamically imported. It normalizes modern CSS colors and
SVG dimensions in html2canvas's cloned document, and disables only the card
backface machinery in that clone. Live content and responsive layout are not
restyled. Preview URLs are revoked on close, resize, result changes, and unmount.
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
