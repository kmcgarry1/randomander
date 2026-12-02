# Proposal

## Why

The draw results experience needs three improvements that directly impact user satisfaction and usability:

1. **Sharing friction**: Users want to share their drawn commanders with others, but currently must manually take screenshots or use browser tools—no native export exists.
2. **Visual instability**: The skip-reveal button and "roll saved" toaster announcement both trigger layout shifts, disrupting the visual flow and potentially distracting users during reveal animation.
3. **Tag discoverability**: The tag system is underutilized because the button and information panel are visually subtle, requiring users to discover them through exploration.

## What Changes

- **Add a "Share Results" button** that exports the current draw result as a downloadable image or clipboard-ready screenshot, capturing card artwork and any active theme badges in a clean, responsive image. Export omits application controls, links, separate color identity, rules text, prices, and repeated card metadata.
- **Stabilize result UI layout** by reserving space for the skip-reveal button during reveal and preventing toaster notifications from shifting the page content during the save announcement.
- **Improve tag visibility** through visual design refinements—increased prominence for the tag button, clearer labeling, and better contrast in the tags panel.

## Capabilities

### New Capabilities

- `draw-results-export`: Export and sharing of drawn commander results as images

### Modified Capabilities

- `draw-discovery`: Enhance visual stability and information prominence in the draw result display

## Impact

**Code areas affected:**
- `src/features/draw/DrawView.vue` - Add share button UI and layout spacing
- `src/features/draw/components/HeroStage.vue` - Reserve space for skip button, improve tag visibility
- `src/features/draw/components/` - New share/export component and tag panel refinements
- `src/stores/randomander.ts` - Export result state/metadata if needed

**APIs / External services:**
- dom-to-image or html2canvas for screenshot capture (or native Canvas/SVG rendering)

**User-facing changes:**
- New "Share results" button on completed draws
- Smoother reveal animation without layout jump
- More prominent tag button and information display
- Tags discoverable without scrolling or manual exploration

**Browser/compatibility:**
- Requires canvas API for image export; graceful fallback for older browsers
