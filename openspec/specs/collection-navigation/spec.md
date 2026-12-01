# collection-navigation Specification

## Purpose

Let users recognize and revisit their stored pulls and move between supporting panels and Draw without losing context or access to dismissal controls.

## Requirements

### Requirement: Recognizable collection entries
History and Saved SHALL show complete, wrapping card names as the primary entry content, with mode and timestamp as secondary metadata. Paired cards and comparison options SHALL retain their grouping. Thumbnails SHALL supplement the names rather than provide the only identification.

#### Scenario: Distinguishing long names
- **WHEN** two stored pulls have long names sharing the same prefix at 320px width
- **THEN** their complete names are available without hover or loading each pull
- **AND** option and pairing relationships remain identifiable without horizontal page overflow

### Requirement: Explicit restore actions
Each stored entry SHALL expose a View pull action whose accessible name identifies the target. Activating it SHALL restore the existing record to Draw, close the panel, and move focus to the revealed result heading. It SHALL NOT start a fresh random draw or duplicate the record.

#### Scenario: Revisiting a saved pull
- **WHEN** a keyboard user activates View pull on a saved entry
- **THEN** the stored cards are restored, focus reaches their result heading after reveal, and no fresh random draw or duplicate collection entry is created

### Requirement: Persistent panel dismissal
History, Saved, and Settings SHALL provide a labeled Close control that remains visible while panel content scrolls. Closing SHALL restore focus to the invoking control and preserve the underlying draw. Modal keyboard containment and Escape dismissal SHALL remain supported.

#### Scenario: Leaving a long panel
- **WHEN** the user scrolls to the bottom of Settings or a 40-entry collection
- **THEN** Close remains visible and operable without scrolling back to the top
- **AND** closing returns focus to the invoker with the previous draw preserved

### Requirement: Collection safety remains explicit
Collection presentation changes SHALL retain empty-state guidance, capacity information, confirmation before clearing a collection, and explicit consent before replacing the oldest saved pull at capacity. Remove and Clear actions SHALL remain visually distinct from View pull.

#### Scenario: Saving at capacity
- **WHEN** a user tries to save another pull with 40 saved entries
- **THEN** the existing replacement dialog identifies the consequence and allows cancellation before an entry is replaced

#### Scenario: Empty collection
- **WHEN** History or Saved is empty
- **THEN** the panel explains how to populate it and offers an action returning to Draw
