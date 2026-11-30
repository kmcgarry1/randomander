# Proposal

## Why

Randomander has a strong card-focused identity and existing accessibility safeguards, but small interface text, duplicated mode controls, image-dependent card reading, and dense mobile overlays make choosing and evaluating a draw unnecessarily demanding. A review of the current Vue implementation and local Chromium screens on 30 November 2026 identifies a focused path to improve legibility and task clarity without changing randomization or persistence contracts.

## What Changes

- Establish readable typography, semantic surface hierarchy, and consistent action sizing across Draw, Filters, History, Saved, Settings, and theme generation.
- Make mode selection and active filters discoverable on phones; simplify repeated onboarding content and separate draw configuration from preferences.
- Add reveal-safe, selectable card rules text using the existing CardRulesText component; place result identity before artwork and associate each card with its facts and actions.
- Improve collection scanning with complete card names and descriptive restore actions; retain existing capacity and destructive-action safeguards.
- Keep panel dismissal reachable, explain configuration effects in plain language, and preserve keyboard focus, reduced motion, and recovery behavior.
- Deliver in three ordered increments: readable foundations; draw/filter/results flows; collection/panel polish and regression evidence. The design records findings, scope, priorities, tradeoffs, and acceptance gates.

## Capabilities

### New Capabilities

- `interface-legibility`: Shared readable text, control sizing, contrast, reflow, and focus visibility across application surfaces.
- `draw-discovery`: Discoverable mode/filter configuration and readable non-comparison draw results.
- `collection-navigation`: Recognizable stored pulls, explicit restore actions, and reachable panel dismissal.

### Modified Capabilities

- `commander-comparison`: Add selectable, reveal-safe card rules text to each option while preserving existing hierarchy, pairing, links, and independent controls.

## Impact

Affected surfaces include AppShell, DrawView, HeroStage, ChoiceOptionsSection, CardRulesText, PrestigeCard, OptionsModal, SupportPanel, HistoryView, SavedView, SettingsView, ErrorBanner, and theme generation components. Extend existing Vitest and Playwright coverage. Reuse Vue 3, TypeScript, Pinia composables, Tailwind utilities, existing semantic tokens, and installed testing tools; no new dependency is proposed.

No changes to Scryfall/EDHREC contracts, random sampling, collection limits, storage envelopes, migration, or persisted preference semantics are planned. Existing completed changes for error handling and theme generation remain intact. No routing replacement, broad CSS rewrite, new branding, accounts, search system, or analytics rollout is included. This change contains planning artifacts only; implementation requires a subsequent apply request.
