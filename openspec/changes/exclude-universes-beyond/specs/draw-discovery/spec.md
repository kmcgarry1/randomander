# Spec Delta

## ADDED Requirements

### Requirement: Discoverable Universes Beyond preference
Draw SHALL expose an "Exclude Universes Beyond" switch beside Filters without opening a panel or expanding mode controls. It SHALL default to off, support keyboard operation in Commander/Partner, and explain that Magic-themed equivalents remain eligible. When effective, the filter summary SHALL include "No Universes Beyond" and count it as one active filter. Disabling it SHALL remove that chip and count contribution.

#### Scenario: Enable exclusion directly in Draw
- **WHEN** a user views Draw in Commander or Partner mode with Filters closed and mode controls collapsed
- **THEN** Exclude Universes Beyond is visible and operable beside Filters
- **WHEN** the user enables it
- **THEN** the preference applies immediately without an additional Apply action
- **AND** Draw shows the active chip and updated count without opening a panel

#### Scenario: Keyboard and compact layout
- **WHEN** a user configures exclusion with the keyboard or at 320px width
- **THEN** the switch has its visible accessible name, a readable explanation, and a visible focus indicator
- **AND** the label and explanation wrap without horizontal overflow

### Requirement: Inactive preference in Spark
Draw SHALL keep the Universes Beyond switch visible but disabled in Spark, with the explanation "Applies to Commander and Partner" associated with it. Spark's active-filter summary and count SHALL exclude this preference. Entering Spark SHALL retain the stored choice; returning to Commander or Partner SHALL re-enable the switch with that choice and restore its effective summary.

#### Scenario: Switch modes with exclusion enabled
- **WHEN** a user enables exclusion and switches to Spark
- **THEN** Spark shows the disabled switch with its retained checked state and explanatory text, without an active exclusion chip
- **AND** returning to Commander or Partner re-enables the switch with exclusion still on

#### Scenario: Disable exclusion
- **WHEN** a user turns off the switch directly in Commander or Partner Draw
- **THEN** Draw removes the exclusion chip and its filter-count contribution
- **AND** the next draw can include Universes Beyond under the remaining active filters

### Requirement: Distinguishable captured-filter recovery
The primary retry action for a failed draw or partner workflow SHALL be labeled "Retry with previous filters" and explain that it restores that operation's filters. Combined cache-clearing/replay actions SHALL explain both effects. Randomize SHALL remain the action for a fresh draw using the settings currently shown. Unrelated storage recovery actions SHALL retain their operation-appropriate labels.

#### Scenario: User changes filters after a failed draw
- **WHEN** a failed draw can be retried and the user has since changed the exclusion preference
- **THEN** the recovery action is labeled Retry with previous filters and its explanation makes the restoration clear before activation
- **AND** Randomize remains available for a new draw with the currently displayed preference
