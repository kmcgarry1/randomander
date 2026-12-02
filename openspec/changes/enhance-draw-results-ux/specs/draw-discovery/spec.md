# Spec Delta

## ADDED Requirements

### Requirement: Stable result display during reveal
**CHANGE**: Remove space reservation concept; use floating UI instead.

The result display layout SHALL NOT shift content when reveal completes, when the skip-reveal button appears, or when save/share feedback displays. Users SHALL experience uninterrupted visual flow during and after the reveal animation. All feedback mechanisms (toast notifications, floating buttons) are positioned outside the content flow.

#### Scenario: Share button appears after reveal completes
- **WHEN** a reveal animation completes
- **THEN** a "Share results" button appears floating at center-bottom of screen
- **AND** the floating button does NOT trigger any layout reflow in the content area
- **AND** the button remains accessible and clickable without covering critical card information

#### Scenario: Save confirmation does not shift layout
- **WHEN** a user saves the result and confirmation feedback displays
- **THEN** a floating toast notification appears at center-bottom
- **AND** the toast does NOT cause any visible cards or buttons to shift or reflow
- **AND** the toast auto-dismisses after 3-4 seconds
- **AND** if multiple toasts appear, they queue vertically without overlapping content

#### Scenario: Skip button during reveal (no space reservation)
- **WHEN** a reveal animation is in progress
- **THEN** the skip button floats at center-bottom without reserving space in the layout
- **AND** cards remain in their original positions throughout the animation

### Requirement: Prominent tag controls and information
The tag/theme system SHALL be visually discoverable without requiring user interaction or exploration. The tag button and information panel SHALL be clearly labeled and distinguishable from other UI elements.

#### Scenario: Tag button prominence
- **WHEN** a draw result completes
- **THEN** the tag button (or equivalent tag control) is visually prominent with clear labeling
- **AND** users can immediately see that tag/theme information is available without clicking through Settings

#### Scenario: Tags panel visibility
- **WHEN** a user opens the tags/theme panel
- **THEN** active tags and theme badges are displayed with sufficient contrast and size
- **AND** the panel layout does not obscure the result cards or critical information

### Requirement: Improved visual hierarchy in results
Result metadata and controls SHALL follow a clear visual hierarchy. Essential information and actions SHALL be visually distinct from supplementary content.

#### Scenario: Results info hierarchy
- **WHEN** viewing a completed result
- **THEN** the card name and artwork are primary focal points
- **AND** secondary actions (links, theme info) are visually subordinate without being hidden
- **AND** save and share buttons are equally accessible and distinguishable

### Requirement: Share button behavior in both single and choice modes
The share button SHALL be hidden during the reveal animation and appear only after the reveal completes on a fully-static result. In choice mode, the button remains visible after choices load. Export SHALL capture the fully-revealed static state only.

#### Scenario: Share button hidden during reveal (single mode)
- **WHEN** a reveal animation is active
- **THEN** the share button is not rendered (v-if guard)
- **AND** when user skips the reveal, the button immediately appears
- **AND** the button never captures mid-animation or partially-revealed frames

#### Scenario: Export in choice mode
- **WHEN** a user is viewing choice options (after they load)
- **THEN** a floating share button is visible at center-bottom
- **AND** the export captures all choice artwork in a clean responsive grid using the current result width
- **AND** desktop exports and mobile exports adapt their artwork grouping to the available width
