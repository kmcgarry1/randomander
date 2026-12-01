# Spec Delta

## ADDED Requirements

### Requirement: Discoverable Universes Beyond preference
Commander and Partner Filters SHALL expose a keyboard-operable switch named "Exclude Universes Beyond", off by default. Its description SHALL explain that Magic-themed equivalents remain eligible and the setting applies to commander and partner selections. When effective, the Draw filter summary SHALL include "No Universes Beyond" and count it as one active filter. Disabling it SHALL remove that chip and count contribution.

#### Scenario: Enable exclusion from Filters
- **WHEN** a user opens Filters in Commander or Partner mode and enables Exclude Universes Beyond
- **THEN** the preference applies immediately without an additional Apply action
- **AND** the existing Done action closes Filters and Draw shows the active chip and updated count

#### Scenario: Keyboard and compact layout
- **WHEN** a user configures exclusion with the keyboard or at 320px width
- **THEN** the switch has its visible accessible name, a readable explanation, and a visible focus indicator
- **AND** the label and explanation wrap without horizontal overflow

### Requirement: Inactive preference in Spark
Spark Filters SHALL hide the Universes Beyond switch. Spark's active-filter summary and count SHALL exclude this preference. Entering Spark SHALL retain the user's stored choice so returning to Commander or Partner restores the switch state and its effective summary.

#### Scenario: Switch modes with exclusion enabled
- **WHEN** a user enables exclusion and switches to Spark
- **THEN** Spark exposes no actionable Universes Beyond control or active exclusion chip
- **AND** returning to Commander or Partner shows exclusion enabled again

#### Scenario: Disable exclusion
- **WHEN** a user turns off the switch in Commander or Partner Filters
- **THEN** Draw removes the exclusion chip and its filter-count contribution
- **AND** the next draw can include Universes Beyond under the remaining active filters
