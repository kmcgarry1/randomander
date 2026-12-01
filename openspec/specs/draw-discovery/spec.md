# draw-discovery Specification

## Purpose

Help users configure a draw and understand its cards without relying on artwork, hidden configuration, or knowledge of application terminology.

## Requirements

### Requirement: Discoverable draw configuration
Draw SHALL display the selected mode, its short explanation, and an explicitly labeled Change mode action on compact layouts. A visible Filters action SHALL expose the active filter count and a readable summary of applied constraints even when mode controls are collapsed. The empty state SHALL explain the next action without repeating a second set of mode cards.

#### Scenario: First draw on a phone
- **WHEN** a user opens Draw at 390px width with no results
- **THEN** the selected mode, Change mode, Filters, and Randomize are discoverable without opening Settings
- **AND** the empty state provides a short instruction rather than another three-card mode guide

#### Scenario: Returning with active filters
- **WHEN** a user returns to Draw with saved filter preferences and collapsed mode controls
- **THEN** the visible summary identifies the effective constraints and the Filters action exposes the active count

### Requirement: Focused filter configuration
Filters SHALL group color restrictions, popularity, and mode-specific choices with clear labels. Mode selection SHALL live in Draw; Filters SHALL identify the current mode and offer a Change mode action that returns focus to Draw's mode controls. Inapplicable controls SHALL be hidden or visibly explained. Changes SHALL retain their existing immediate application behavior and Done SHALL close the panel.

#### Scenario: Editing filters for a spark
- **WHEN** the user opens Filters in 3-card spark mode
- **THEN** relevant spark options are available and unavailable commander-only options cannot appear actionable
- **AND** changing a filter immediately updates its summary without implying a separate Apply step

#### Scenario: Changing mode from filters
- **WHEN** the user activates Change mode inside Filters
- **THEN** Filters closes, Draw's mode controls expand when necessary, and focus moves to the current mode control
- **AND** the existing mode-change normalization rules remain in effect

### Requirement: Readable result structure
After reveal, non-comparison results SHALL show their title before artwork and associate each card's name, identity, type, available price, rules disclosure, and actions with that card. At phone widths, multi-card results SHALL stack readable card groups. Cards SHALL remain fully visible without cropping.

#### Scenario: Partner or spark result on a phone
- **WHEN** two or three cards finish revealing at 320px or 390px width
- **THEN** the result title precedes the cards, cards appear in order in a single column, and each card's facts can be distinguished from the others

### Requirement: Selectable card text
Each revealed result card SHALL offer a keyboard-operable Card text disclosure with selectable names, type lines, and rules for all available faces. Missing rules SHALL have an explicit fallback. No identifying text or disclosure SHALL be exposed before reveal completion. Disclosure state SHALL reset for a new result.

#### Scenario: Reading without artwork
- **WHEN** a user expands Card text for a revealed double-faced card whose image fails to load
- **THEN** both faces' available names, type lines, and rules remain readable as text
- **AND** missing rules are labeled No oracle text

#### Scenario: Reveal and replacement
- **WHEN** a new result is preparing or revealing
- **THEN** identifying rules and disclosure controls are absent from the visible and accessibility surfaces
- **AND** completing or skipping reveal exposes the same collapsed disclosures
