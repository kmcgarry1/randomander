# Spec Delta

## Purpose

Apply the user's commander eligibility preferences consistently to new commander and partner selections, including follow-up requests and recovered operations.

## ADDED Requirements

### Requirement: Printing-based Universes Beyond exclusion
The system SHALL offer an optional Universes Beyond exclusion preference, disabled by default. When enabled for Commander or Partner mode, every newly selected card SHALL be a printing not classified by Scryfall as Universes Beyond. Magic-themed equivalents, including Universes Within versions, SHALL remain eligible when they satisfy all other active constraints. An excluded printing SHALL NOT cause all printings of its card identity to be excluded.

#### Scenario: Preference is disabled
- **WHEN** a user draws with the preference disabled
- **THEN** Universes Beyond classification imposes no additional restriction on the eligible pool

#### Scenario: Magic-themed equivalent exists
- **WHEN** exclusion is enabled and a card has both a Universes Beyond printing and an eligible Magic-themed equivalent
- **THEN** the Magic-themed printing remains eligible
- **AND** the Universes Beyond printing is not selected

#### Scenario: Only crossover printings are eligible without this preference
- **WHEN** exclusion is enabled and every otherwise eligible printing of a card is Universes Beyond
- **THEN** that card is not selected

### Requirement: Complete commander workflow coverage
Exclusion SHALL apply to initial Commander and Partner draws, every comparison option, and all newly selected partner or Background follow-ups. Fixed named partners SHALL obey the same exclusion and pair legality rules. Existing color, popularity, and Commander-legality restrictions SHALL continue to apply. Spark draws SHALL ignore the preference, including when a Spark card is commander-eligible.

#### Scenario: Comparison and partner selections
- **WHEN** a filtered draw produces two commander options or a partner pair
- **THEN** every selected card satisfies the exclusion preference
- **AND** requesting a partner for one option preserves the other option and applies exclusion to the new card

#### Scenario: Named partner is excluded
- **WHEN** a commander requires a named partner and no eligible non-Universes-Beyond printing of that partner satisfies the active restrictions
- **THEN** the system does not return an excluded or unrelated replacement partner
- **AND** the operation follows the bounded empty-pool or candidate-rejection behavior

#### Scenario: Background follow-up
- **WHEN** a filtered workflow selects a Background or selects a commander for a Background
- **THEN** the new card satisfies exclusion and the resulting pair remains legal

#### Scenario: Spark remains unrestricted by this preference
- **WHEN** a user with exclusion enabled draws in Spark mode
- **THEN** this preference does not restrict any of the three Spark cards
- **AND** the preference remains enabled when the user returns to Commander or Partner mode

### Requirement: Persistent and recoverable eligibility preference
The preference SHALL persist across reloads and be included in the option snapshot attached to new draw records and recoverable operations. Older supported preferences, collection records, and recovery records that omit the preference SHALL remain readable and treat the missing value as disabled.

#### Scenario: Reload and legacy data
- **WHEN** saved preferences contain an enabled exclusion value
- **THEN** reload restores it
- **AND** otherwise valid older supported records without the field still load with exclusion disabled

### Requirement: Consistent eligibility during requests and recovery
Changing the effective preference SHALL invalidate the current draw and cancel any active draw according to the existing filter-change behavior. Late responses SHALL NOT commit an obsolete result. Explicit recovery replay SHALL restore and use the operation's captured preference alongside its other inputs.

#### Scenario: Filter changes during a draw
- **WHEN** exclusion changes during a Commander or Partner request
- **THEN** the old request is cancelled and its late result is not displayed or recorded
- **AND** the next draw uses the new preference

#### Scenario: Explicit recovery replay
- **WHEN** a user activates Retry with previous filters for a saved recoverable draw or partner operation
- **THEN** the operation's captured exclusion preference is restored with its other inputs and used for the replay
- **AND** the visible filter state reflects those restored inputs

#### Scenario: Retry restores exclusion off after it was enabled
- **WHEN** a draw failed with exclusion off, the user enables exclusion, and then activates Retry with previous filters
- **THEN** replay restores exclusion off and uses the failed operation's captured filters
- **AND** the visible switch and active-filter summary reflect exclusion off

#### Scenario: Fresh draw uses the current preference
- **WHEN** a draw failed with exclusion off, the user enables exclusion, and then activates Randomize
- **THEN** the new draw uses exclusion on and the currently displayed filters instead of the failed operation's snapshot

### Requirement: Preservation of existing collections
Enabling exclusion SHALL NOT delete History or Saved entries or rewrite them to remove crossover cards.

#### Scenario: Existing collection includes crossover cards
- **WHEN** exclusion is enabled while History or Saved contains Universes Beyond cards
- **THEN** those entries remain available unchanged

### Requirement: No silent filter relaxation
When no eligible result can be found with exclusion enabled, the system SHALL explain that no result matched the active filters and offer the existing filter-adjustment or retry path. It SHALL NOT disable exclusion, fall back to an unfiltered response, or exceed existing workflow request limits. Cached responses and retries SHALL NOT bypass the captured preference.

#### Scenario: Empty filtered pool
- **WHEN** the upstream service reports no cards matching the constrained query
- **THEN** the user receives a no-matching-result explanation
- **AND** exclusion remains enabled without an unfiltered retry

#### Scenario: Cached named partner from an unrestricted request
- **WHEN** an earlier unrestricted named-partner response is cached and a new filtered operation requests that partner
- **THEN** the unrestricted cached response is not accepted as proof of filtered eligibility
- **AND** any selected printing satisfies the current operation's captured preference
