# Commander Theme Generation Specification

## Purpose

Give users a random EDHREC deckbuilding theme or tag for a generated commander, with explicit scope control and navigation filtered to its colour identity.

## Requirements

### Requirement: Generation targets a revealed command zone
The system SHALL offer theme generation for each revealed commander or complete commander pair, including individual comparison options. The action SHALL be unavailable before reveal, during commander replacement, for a lone Background, or for a three-card spark.

#### Scenario: Generate for a comparison option
- **WHEN** the user requests a theme for one revealed comparison option
- **THEN** the dialog and result target only that option's commander or pair

#### Scenario: Ineligible result
- **WHEN** no commander is revealed or the result is a spark or lone Background
- **THEN** no actionable theme-generation control is offered

### Requirement: Explicit scope selection
The dialog SHALL say "This will generate from the entire list of EDHREC themes and tags. Would you like to limit it to just themes and tags associated with this commander?" and include a labelled checkbox, Generate, and Cancel. The checkbox SHALL start unchecked on each opening. Checking it SHALL restrict generation to the selected command zone; opening or changing the checkbox SHALL NOT generate a result.

#### Scenario: Default full catalogue
- **WHEN** the user opens the dialog and confirms without checking the checkbox
- **THEN** generation uses the entire available EDHREC theme/tag catalogue

#### Scenario: Commander scope
- **WHEN** the user checks "Limit to this commander's themes and tags" and confirms
- **THEN** only entries associated with that commander are eligible

#### Scenario: Pair scope
- **WHEN** the user requests restricted generation for a completed pair
- **THEN** the dialog identifies both cards and generation uses EDHREC associations for that pair, not a union of unrelated single-commander lists

#### Scenario: Cancel
- **WHEN** the user cancels or presses Escape
- **THEN** the dialog closes without replacing any existing result and focus returns to its trigger

### Requirement: Complete and unbiased candidate pools
The system SHALL sample uniformly from distinct valid entries in the selected pool, including themes and other tags. The global pool SHALL NOT be narrowed by commander association or colour identity. Restricted candidates SHALL have a positive commander-specific association. Display limits and popularity SHALL NOT truncate or weight either pool. Repeated results on separate generations SHALL be allowed.

#### Scenario: Theme appears in multiple categories
- **WHEN** an EDHREC entry appears more than once in source data
- **THEN** it has one chance per generation, equal to each other distinct eligible entry

#### Scenario: More than four associated tags
- **WHEN** a commander has more than four valid associated tags
- **THEN** every associated tag is eligible, including those not shown in metadata badges

#### Scenario: Taxonomy includes unused tags
- **WHEN** commander data contains zero-count taxonomy entries
- **THEN** those entries are excluded from restricted generation

### Requirement: Colour-filtered result navigation
A generated result SHALL show its label, selected scope, and an HTTPS EDHREC link for that tag filtered to the exact command-zone colour identity. Pairs SHALL use the union of both identities. Colourless and five-colour identities SHALL be explicit filters. Link construction SHALL reject unsafe destinations and SHALL NOT substitute an unfiltered page. Existing external-link visibility preferences SHALL remain respected.

#### Scenario: Two-colour commander
- **WHEN** a white-black commander receives Aristocrats
- **THEN** its link opens the EDHREC Aristocrats page with the Orzhov identity selected, regardless of generation scope

#### Scenario: Colourless or paired result
- **WHEN** a colourless commander or a pair receives a result
- **THEN** the link uses the explicit colourless filter or the pair's combined identity respectively

#### Scenario: Links hidden or identity unavailable
- **WHEN** external links are hidden or a safe filtered destination cannot be derived
- **THEN** the result remains readable without an actionable misleading link; an unavailable destination is explained when links are enabled

### Requirement: Failures preserve scope and commander data
The system SHALL show loading, empty-pool, and request-failure feedback. It SHALL prevent duplicate submissions while loading, permit retry of the requested scope, and keep commander cards and previous valid results visible. Missing or empty commander associations SHALL NOT silently fall back to the global pool. Malformed or incomplete catalogue responses SHALL NOT be presented as a complete pool.

#### Scenario: No associations
- **WHEN** restricted generation has no valid associations or no resolvable EDHREC commander page
- **THEN** the UI explains the limitation and allows the user to explicitly choose the full catalogue or cancel

#### Scenario: Request fails
- **WHEN** fetching the selected pool fails
- **THEN** the UI shows an actionable error and retry control without changing the selected scope or current cards

### Requirement: Results remain bound to their originating commander
The system SHALL keep theme results session-only and associate requests with the selected command zone. Replacing a commander or partner SHALL clear its theme result and invalidate pending work. Cancelled or obsolete requests SHALL NOT publish results. Theme generation SHALL NOT alter History, Saved, commander choices, or draw randomness.

#### Scenario: Commander changes during loading
- **WHEN** a different commander or partner replaces the request target before completion
- **THEN** the old response is ignored and no old theme is displayed for the new command zone

### Requirement: Accessible scope and result interaction
The dialog SHALL expose its title and description, a keyboard-operable labelled checkbox, trapped focus, Escape dismissal, and restored trigger focus. Loading, errors, and generated results SHALL be announced accessibly. Controls and text SHALL remain usable on narrow screens and with reduced motion.

#### Scenario: Keyboard generation
- **WHEN** a keyboard user opens the dialog, changes scope, and generates
- **THEN** focus stays within the dialog until dismissal and the resulting theme or error is announced
