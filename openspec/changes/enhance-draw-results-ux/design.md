# Design

## Context

Randomander is a Vue 3 + TypeScript + Pinia application that uses Tailwind CSS for styling. The draw feature uses:
- **HeroStage.vue** for displaying result cards with reveal animations
- **DrawView.vue** for orchestrating draw modes, reveal timing, and save state
- **PrestigeCard.vue** for the reveal animation effect
- Pinia stores for state management (`randomander.ts`, `themeGenerator.ts`)
- Material Design 3 component library for UI controls

The skip-reveal button and save confirmation toaster both operate in the result display area, causing layout shifts due to dynamic content insertion and removal.

## Goals / Non-Goals

**Goals:**
1. Add a "Share results" button that exports the drawn result as a downloadable/copyable image
2. Stabilize the result display layout to eliminate jumps from skip button and toaster
3. Improve discoverability and visual prominence of the tag/theme system
4. Maintain accessibility (focus management, screen readers, keyboard navigation)
5. Keep the solution compatible with browsers lacking canvas/clipboard support

**Non-Goals:**
- Modifying the reveal animation itself or timing
- Adding social media API integrations (direct sharing to Twitter, etc.)
- Changing theme generation logic or capabilities
- Redesigning the entire draw page UI (focus on result area only)

## Decisions

### 1. Image Export Implementation
**Decision**: Use `html2canvas` or native Canvas API for capturing the result card area and converting to PNG/JPEG.

**Rationale**:
- html2canvas handles complex DOM hierarchies (card images, text, badges) without manual layout
- Native Canvas API offers better performance but requires more manual rendering
- Both support copy-to-clipboard and download workflows

**Alternatives**:
- Server-side screenshot service: adds latency and infrastructure; rejected in favor of client-side
- CSS-only print stylesheet: insufficient for clip board workflow; would require iframe/print dialog

**Choice**: Start with `html2canvas` for robustness, optimize to native Canvas if performance is critical

The renderer and capture adapters load only on Share results activation. The user
approved a separately capped 50 KiB gzip export chunk and a measured UI allowance
on 2026-12-01. Application JavaScript is capped at 100 KiB, the largest chunk at
85 KiB, and CSS at the existing 20 KiB. The build manifest enforces the lazy
boundary; see `docs/testing.md` for measurements and review rationale.

### 2. Layout Stabilization & Floating UI
**Decision**: 
- Hide share button during reveal animation; only show when `revealComplete === true`
- Use floating, fixed-position UI for share buttons and toast notifications
- Toast notifications positioned at center-bottom, auto-dismiss after 3-4 seconds
- Share buttons also positioned center-bottom (floating), above toast in z-order

**Rationale**:
- Hiding share during reveal prevents capture of mid-animation states and eliminates timing race conditions
- Floating UI (fixed position) is completely outside content flow—no layout shifts whatsoever
- Center-bottom toast and buttons share the same viewport anchor for visual coherence
- Floating elements never interfere with keyboard navigation or content reflow
- Cleaner than space reservation: no empty gaps, no dynamic height calculations

**Alternatives**:
- Reserved space + inline announcements: simpler for skip button, but still causes layout shifts
- Hide all elements: simpler but no visual feedback during save

**Choice**: Floating center-bottom UI for both share button and toast; hide share during reveal

### 3. Choice Mode Export Support
**Decision**: Support exporting all choice options as a responsive grid in choice mode. Share button floats at center-bottom, same as HeroStage. Export derives a clean artwork layout from the completed choices, retaining all options and their themes. It does not capture the full application panel.

**Rationale**:
- Use case: "Here are my options, what do you think?" is a natural sharing scenario
- Floating button keeps it accessible but doesn't interfere with choice card layout
- Responsive export retains the result order and adapts artwork grouping to the current viewport
- Two-column desktop → single-column mobile automatically

**Alternatives**:
- Export individual choice cards: more granular sharing, but adds complexity (multiple buttons)
- Hide share in choice mode: simpler, but loses valuable sharing use case

**Choice**: Export all choices as artwork groups, responsive layout, floating center-bottom button

### 4. Export Fallback and Error Handling
**Decision**: Gracefully degrade if canvas/clipboard APIs unavailable. Show informative toast on failure.

**Rationale**:
- Some browsers (older IE, privacy-restricted environments) lack these APIs
- Users should know why export failed, not silently ignore the button

**Alternatives**:
- Hide button entirely on unsupported browsers: poor UX, users wonder if feature exists
- Always show, always fail: annoying and unclear

**Choice**: Show button, explain unavailability on click

### 5. Export Format and Quality
**Decision**: Download as JPEG at 85% quality and copy as PNG for browser clipboard compatibility. Use the current result width with responsive artwork grouping; the cleaned content determines image height.

**Rationale**:
- JPEG 85% is visually lossless to eye, significantly smaller files than PNG
- The preview shows the clean export composition before download or copy
- Avoids fixed-layout complexity and browser-specific rendering differences

**Alternatives**:
- PNG: lossless, larger files; PNG-only approach rejected in favor of JPEG default
- Fixed 2-column layout in choice mode: inconsistent with mobile viewport rendering
- High DPI export: file size balloons; rejected for smaller, faster shares

**Choice**: JPEG 85% downloads, PNG clipboard copies, responsive viewport capture (format exception approved by the user).

### 6. Floating UI Coordination
**Decision**: Share buttons and toast notifications both use fixed positioning at center-bottom. Z-order: share button on top, toast below. Both are outside content flow entirely.

**Rationale**:
- Single visual anchor point (center-bottom) reduces cognitive load
- Fixed position prevents any layout shift in content area
- Z-order keeps button clickable, toast dismissible and readable
- Same positioning logic for HeroStage and ChoiceOptionsSection consistency

**Alternatives**:
- Separate anchors (button top-right, toast center-bottom): inconsistent UX
- Inline elements: layout shifts, complicates reveal/save coordination

**Choice**: Center-bottom anchor for both, button above toast in z-order

## Risks / Trade-offs

**Risk**: html2canvas fails to capture certain card styles (shadows, transforms, gradients)
→ **Mitigation**: Test with PrestigeCard animations disabled; keep export scope simple (static result view only, not mid-animation). Validation step in tasks.

**Risk**: Floating button obscures content on small screens
→ **Mitigation**: Use fixed width/height, position with safe-area insets; validate at 320px width. Toast queuing prevents both from overlapping long-term.

**Risk**: Floating button positioned above scroll area; might not be visible if user is scrolled down
→ **Mitigation**: Button is `position: fixed` to viewport, always visible. No scroll interaction needed.

**Risk**: Clipboard API not available on all contexts (HTTP vs HTTPS, iframes)
→ **Mitigation**: Provide fallback download option; test both workflows. Show error toast if copy fails.

**Risk**: JPEG compression artifacts on card text or fine details
→ **Mitigation**: 85% quality balances file size and visual quality; acceptable for social sharing. Users who need lossless can use screenshot tools.

**Risk**: Many tags cause wrap/overflow on small screens, changing export dimensions
→ **Mitigation**: Let layout flow naturally; tags wrap as needed. Export retains theme badges while omitting interactive controls and redundant metadata. If too wide, consider truncating tag display to N + "X more" but defer to implementation.

**Trade-off**: Share button hidden during reveal vs. capturing mid-animation
→ **Solution**: Hidden button eliminates need to handle animation capture complexity; cleaner UX (share only when result is finalized)

## Migration Plan

1. **Phase 1**: Add skip-reveal space reservation and fix toaster positioning (no new features)
2. **Phase 2**: Implement export button UI and html2canvas integration
3. **Phase 3**: Make tag button more prominent and add inline tag preview
4. **Phase 4**: Validation and polish (accessibility, mobile testing, edge cases)

Rollback: Each feature is feature-flagged or conditional on `display.showShareButton` / `display.showTagBadges`. Can disable via settings without code change.

## Open Questions

- Should the exported image include external Scryfall/EDHREC links as QR codes? (Deferred to implementation; for now, just card + tags)
- What dimensions/aspect ratio should the export target? (Deferred to implementation; start with card native size + padding)

## Approved refinement ? 2026-12-02

The user confirmed clipboard pasting works but rejected the visual appeal of the full-panel image. They selected a clean export layout and explicitly excluded separate color identity and card text because the artwork provides that information. This supersedes exact on-screen/WYSIWYG capture wherever referenced above.

Build the artwork composition only in html2canvas's cloned document: short result heading, card images in their existing order, choice labels when applicable, and visible theme badges. Omit links, buttons, disclosures, prices, separate type/color metadata, and repeated card names. Use existing theme tokens and Tailwind spacing. Keep full, uncropped artwork, current selected card faces, responsive single/multiple columns, and comfortable margins. The live Draw layout and its accessibility content remain unchanged. Preserve preview, JPEG/PNG encoding, cancellation, and lazy loading.

Update capture tests to inspect the clean cloned content and verify exclusion of UI, image order, choice grouping, and theme retention. Browser exports keep the result width but no longer match the original panel height. Recheck all supported widths and inspect the actual exported images before recording layout acceptance. Physical-device checks remain required.
