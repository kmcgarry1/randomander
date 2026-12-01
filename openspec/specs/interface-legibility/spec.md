# interface-legibility Specification

## Purpose

Provide readable text and operable controls across Randomander's draw, configuration, collection, and feedback surfaces on desktop and mobile devices.

## Requirements

### Requirement: Readable interface typography
The interface SHALL render body and rules text at least 1rem with line height at least 1.5, control labels and essential explanatory text at least 0.875rem, and supplementary metadata at least 0.75rem. Essential labels SHALL use sentence case. Text SHALL respect the user's root font size.

#### Scenario: Reading application surfaces
- **WHEN** the user views Draw, Filters, History, Saved, Settings, theme generation, or recovery feedback at the default font size
- **THEN** body and rules text measure at least 16px, essential labels and hints at least 14px, and supplementary metadata at least 12px
- **AND** increasing the browser's default font size enlarges the text without clipping actions

### Requirement: Contrast and state recognition
Essential text SHALL have contrast of at least 4.5:1 against its rendered background in light and dark themes. Operable control boundaries and focus indicators SHALL achieve at least 3:1 against adjacent surfaces. Selected and error states SHALL include a non-color cue. Decorative borders and disabled controls are excluded from these thresholds.

#### Scenario: Reading state in either theme
- **WHEN** a user selects a mode, navigates to a panel, or encounters an error in light or dark theme
- **THEN** the selected or error state is indicated through text, shape, or an icon in addition to color
- **AND** text and active control contrast meet the stated thresholds including opacity and backdrop compositing

### Requirement: Reachable controls and reflow
Standalone actions SHALL provide at least a 44 by 44 CSS pixel hit area. At widths of 320, 390, 768, and 1440 CSS pixels and at 200 percent browser zoom, text and actions SHALL reflow without horizontal page scrolling. Fixed navigation and actions SHALL allow content to scroll fully clear of them and SHALL NOT obscure keyboard focus.

#### Scenario: Using a narrow screen
- **WHEN** the user tabs through Draw or scrolls a panel at 320px width with long names and messages
- **THEN** each focused action is visible, all text and actions can be reached, and the page has no horizontal overflow
- **AND** the final content can be scrolled above fixed actions and safe-area insets

### Requirement: Understandable configuration and feedback
Configuration and recovery surfaces SHALL lead with the user-visible effect and a clear next action. Technical service and cache details SHALL be secondary. Changing presentation SHALL preserve cancellation, retry, persistence warnings, modal focus containment, and reduced-motion behavior.

#### Scenario: Recovery and configuration copy
- **WHEN** the user reads a filter explanation, theme-generation scope, or a failed-operation message
- **THEN** the effect and available next action are understandable without reading implementation details
- **AND** existing recovery and cancellation actions remain available with their existing effects
