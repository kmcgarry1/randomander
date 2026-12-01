# Spec Delta

## ADDED Requirements

### Requirement: Readable comparison card text
Each revealed card in a comparison SHALL offer a keyboard-operable Card text disclosure containing selectable names, type lines, and rules for all available faces. Missing rules SHALL have an explicit fallback. Disclosures SHALL remain associated with their card, operate independently, and be absent before reveal. New results SHALL start with disclosures collapsed.

#### Scenario: Reading one option
- **WHEN** a user expands Card text for a card in option 2
- **THEN** its available face names, type lines, and rules are readable without relying on artwork
- **AND** option 1's disclosures and card-face controls remain unchanged

#### Scenario: Missing rules or image
- **WHEN** a revealed comparison card has no rules text or its image fails
- **THEN** its text disclosure remains usable, available identity is shown, and missing rules are labeled No oracle text

#### Scenario: Concealed comparison
- **WHEN** a comparison is preparing or revealing
- **THEN** its card identities, rules text, and disclosure controls are absent from visible and accessibility surfaces
- **AND** normal completion and Skip reveal expose the same collapsed disclosure layout
