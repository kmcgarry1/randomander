# Design

## Context

See proposal.md for motivation and scope. This review is grounded in the current Vue source, existing specifications and tests, and local Chromium inspection on 30 November 2026. The repository was clean and main was current before creating ai/improve-site-usability-legibility.

### Review coverage and limits

Rendered inspection covered the empty desktop Draw at 1440x1000; compact Draw, Filters, Settings, a revealed single card, and a populated Saved panel at 390x844; and a desktop dark-theme result. Result and collection inspection used the existing mocked upstream fixture with a long card name. Its synthetic image is useful for layout only; text clipped inside that fixture image is not evidence of an application image-cropping defect. Screenshots were captured locally in the system temporary directory as randomander-desktop.png, randomander-mobile.png, randomander-filters.png, randomander-settings.png, randomander-result.png, randomander-saved.png, and randomander-dark.png. These are disposable review evidence, not permanent repository assets.

Source review additionally covered comparison, partner and spark layouts, collection empty/capacity/clear states, loading and recovery feedback, theme generation, preference controls, semantic color tokens, and modal focus handling. Existing tests cover many of these contracts. No claim is made that every state was visually exercised, that a complete accessibility audit was performed, or that usability outcomes were measured with participants. Browser zoom, forced colors, screen readers, all responsive breakpoints, and full dark-theme coverage remain explicit implementation acceptance checks.

### Findings and priorities

Priority indicates order and user impact, not a claimed standards violation. P1 is core task readability or discoverability; P2 is supporting-flow clarity and consistency.

| ID | Priority / evidence | Finding and consequence | Planned response |
| --- | --- | --- | --- |
| U1 | P1, rendered + source | AppShell navigation and .m3-label use 0.68rem uppercase text; buttons default to 0.8125rem; many essential explanations use text-xs. Users must work harder to read configuration and navigation. | Adopt readable role-based sizing and sentence-case functional labels. |
| U2 | P1, rendered + source | Draw repeats mode descriptions in the left rail and empty-state cards; Filters repeats the whole selector. On phones the actual selector sits behind the generic Show label. | Keep one mode selector in Draw, label its disclosure Change mode, shorten onboarding, and provide a clear return from Filters. |
| U3 | P1, source | CardRulesText exists and has tests but neither HeroStage nor ChoiceOptionsSection renders it. Card rules depend on artwork even when images fail or are too small. | Reuse the component inside per-card disclosures after reveal, including all faces. |
| U4 | P1, rendered + source | HeroStage places its title after the image. In the phone result capture, identifying text follows a tall card while the fixed draw button and navigation occupy the lower viewport. Spark uses grid-cols-3 even on phones. | Put result identity first, stack phone multi-card groups, and verify scroll clearance and focused-element visibility. The capture shows initial viewport obstruction, not proof that content is permanently unreachable. |
| U5 | P1, rendered + source | Mobile Filters is icon-only in the header. Collapsed mode controls show only a count, while the active constraint chips are hidden. | Put a labeled Filters action and readable active summary in the visible draw summary. |
| U6 | P2, rendered + source | The Filters sheet devotes much of the first viewport to duplicated mode selection. Technical EDHREC explanations compete with effective configuration guidance. | Prioritize color and mode-relevant settings; lead with effect and move implementation detail into secondary help. |
| U7 | P2, rendered + source | Saved/History lead entries with mode, truncate names to two lines, and label restoring an entry Load. Similar names become harder to distinguish. | Lead with complete names, retain paired/option grouping, and use View pull with target-specific accessible names. |
| U8 | P2, source | SupportPanel scrolls the entire slot including its close control. Long Settings and 40-entry collections can move dismissal out of view. | Keep a single sticky panel heading/Close region while preserving focus restoration and Escape. |
| U9 | P2, rendered + source | Nested borders and similar surface fills divide many small areas; global .karsten-shell overrides compete with component radius and heading classes. | Reduce unnecessary nesting in touched surfaces, use existing semantic surfaces, and make explicit local utility choices without a broad stylesheet rewrite. |
| U10 | P2, source | Error hints use small text plus opacity; theme generation has long scope copy; persistence notices can add another large band above Draw. | Apply readable feedback roles, concise scope explanation, and preserve persistence visibility and dismissal. Do not remove or auto-dismiss storage warnings in this change. |

### Existing strengths to preserve

The serif headline, teal accent, restrained lavender surfaces, and full-card artwork form a recognizable identity. Primary Randomize is visually prominent. Comparison already specifies equal option weighting, mobile stacking, reveal concealment, independent card faces, and preference-aware links. Existing modal focus handling, safe-area spacing, reduced-motion support, empty-state actions, save-capacity consent, and collection-clear confirmations provide a solid foundation. No measured contrast failure was established during this review; contrast targets below are acceptance gates, not reported defects.

The baseline passes 52 Vitest files (651 tests passed, 4 skipped) and production build including policy and bundle checks. The local dev server started successfully. These establish a healthy starting point, not validation of the proposed UI.

## Goals / Non-Goals

**Goals:** Make choosing a mode, understanding constraints, reading a result, and returning to a stored pull clear on both phone and desktop. Use observable, testable requirements and incremental component changes. Keep established visual identity and strengthen content hierarchy.

**Non-Goals:** Replace panel navigation with routing, redesign the randomization engine, add a new component framework, change stored state, or remove existing recovery/theme-generation capabilities. Search, sorting, alternate themes, new imagery, and broader brand exploration are deferred until the core flows are improved and observed with users.

## Decisions

### 1. Establish a small typographic and surface hierarchy

Use Tailwind's existing text-base/leading-6 for body and oracle text; text-sm with comfortable leading for controls, essential hints, and navigation; text-xs only for nonessential timestamps or decorative eyebrows. Use sentence case for functional labels. Keep the display serif for the page headline and prominent result names; use the sans family for compact section headings and controls. Bound reading widths with standard max-width utilities and use standard spacing increments. Do not introduce arbitrary per-component color or spacing literals.

Continue using semantic on-surface/on-surface-variant pairs. Use one main surface for content, one supporting surface for configuration, and a selected-state cue; remove redundant nested frames where touching a component. Keep full artwork uncropped. Text contrast targets are 4.5:1, active boundaries/focus 3:1, and standalone hit areas 44x44 CSS pixels as product acceptance targets. Test actual compositing, including opacity and transparent backgrounds.

A blanket font-size increase or replacement theme would have broad side effects and would not fix hierarchy. Prefer focused utilities, with narrowly justified updates to existing shared .m3-button/.m3-label rules where they consistently own the behavior. Existing global CSS may be amended for shared foundations; no new unscoped style system or broad .karsten-shell cleanup is authorized.

### 2. Give draw configuration a single home

Desktop retains its configuration rail. Compact layouts show mode name and explanation, Change mode, a labeled Filters action with count, and wrapping active constraints. Change mode expands the existing selector; hide it again with Hide modes. Filters becomes a configuration panel for color, popularity, and relevant mode-specific controls. Its header identifies the current mode and provides Change mode, which closes the panel, opens the Draw selector, and focuses the current mode. Implement the handoff with a focused UI event/composable; do not add persisted state or duplicate business logic.

Keep immediate application and the Done close action. Retain Reset filters and existing mode-normalization behavior. Rename ambiguous Comparison section copy to Color matching, keeping its existing semantics. Explain the no-effect state when any color count is selected. Use current normalization predicates to determine which mode-dependent controls apply.

The empty state becomes a short explanation and instruction to Randomize; the second set of three mode cards is removed. Mode explanations stay next to the actual selector. Retaining two full selectors was considered, but it preserves duplication and displaces useful filters on phones.

### 3. Use a consistent reading order for results

For HeroStage: result heading, per-card group (name where needed, complete artwork and face control, identity/type/price, Card text disclosure), then result-level actions. Phone pair and spark layouts become one column with normal card aspect ratios; wider layouts use available space without forced decorative rotation. Comparison retains its existing aligned title, stage, facts, and action bands. Put disclosures in the per-card facts area so each belongs to its card, without replacing the established comparison structure.

Use native details/summary around the existing CardRulesText component. Its summary is Card text with the card name in the accessible name; give it the same hit area and focus treatment as other standalone actions. Make disclosures collapsed initially, independent per card, and keyed/reset when the result identity changes. Only mount identifying text and controls after revealComplete. Keep all faces' text together and preserve the existing missing-type/rules fallbacks. Do not fetch additional content or render oracle text as raw HTML.

Always-expanded text was considered but would make comparisons and sparks excessively tall. A disclosure keeps artwork central while providing scalable, selectable reading. No enlargement modal is needed in this increment.

Keep Randomize as the primary draw action; group Save and eligible partner actions together; present theme generation and outbound research as secondary actions with clear labels. Keep external-link preference and validated destinations. Reserve mobile bottom clearance using existing sizing conventions and safe-area calculations; use scroll padding/margins where necessary so focus scrolls above fixed UI. Do not introduce another fixed action bar.

### 4. Improve collections and panels without changing persistence

In History and Saved, place complete card names above secondary mode/date metadata. Keep option and pair group labels and thumbnails. Remove visual two-line truncation; wrap long unbroken text. Rename Load to View pull and give it a record-specific accessible name. Use existing loadRecord behavior and the existing reveal/focus lifecycle to focus the result heading; guard against modal focus restoration stealing focus during the handoff.

Retain separate destructive actions, confirmation dialogs, collection limits, and save-at-capacity consent. This change does not add undo or alter individual Remove behavior. Keep empty-state actions.

Give SupportPanel a small header slot with a sticky solid surface for the title and Close control. Adapt History, Saved, and Settings to supply the header without duplicating headings or close buttons. Retain their non-panel rendering path. Avoid refactoring unrelated panel internals. Maintain useModalFocus, inert backgrounds, and nested-dialog behavior.

Settings keeps its current preference groups but gives Appearance, Display, and Performance clear headings and concise effect-first descriptions; advanced cache and service details remain secondary content. Theme generation keeps its current global/restricted meaning, cancellation, and retry flow, with shorter scope copy and readable controls. Error handling keeps its current state machine and actions; only layout and presentation change.

### 5. Verify behavior and usability separately

Extend existing component tests before introducing new behavior: AppAccessibility, ResponsiveAccessibility, ModalFocus, CollectionSafety, CardRulesText, ChoiceRevealGating, ThemeGenerator, and DrawRecovery. Update existing mode-selection browser helpers when the duplicate selector leaves Filters. Assert user-observable behavior, not exact class strings, except focused shared-token checks where appropriate.

Use existing Playwright mocked upstream fixtures for deterministic result, failure, and collection states. Capture before/after evidence for single commander, pair, spark, mixed comparison, double-faced cards, no image, no oracle text, long names, empty and full collections, theme success/error, loading/cancel, recovery, and persistence failure. Check light/dark at 320, 390, 768, and 1440 widths; prioritize representative state combinations rather than multiplying every state across every viewport. Run available Chromium/WebKit/Firefox projects and axe scans, plus keyboard-only checks. Manually check 200 percent browser zoom, enlarged default fonts, reduced motion, and forced colors; viewport resizing alone is not proof of zoom support.

Acceptance requires all spec scenarios, no clipped or inaccessible content, and no new automated accessibility findings on changed surfaces. Human usability validation is separate: invite 3-5 representative Commander players, including someone new to Randomander, to draw under a stated color constraint, read a card's rules without opening another site, save/view that pull, and return from Settings. Record completion, wrong turns, and hesitation. A directional target is unassisted completion for at least 4 of 5 participants; do not treat this small sample as statistical proof or add telemetry for it. Recruitment is a follow-up product activity, not a blocker to automated implementation completion.

## Risks / Trade-offs

- Larger text and complete names increase page height -> prioritize hierarchy, progressive card-text disclosure, and reliable scroll clearance over fitting everything above the fold.
- Removing mode selection from Filters changes a familiar path -> provide an explicit Change mode handoff, update tests, and retain all modes and existing normalization rules.
- New card text could leak identities during reveal -> mount it only after reveal completion and test normal, skipped, disabled-animation, and restored-result paths.
- Sticky panel headers and modal handoff can steal or obscure focus -> test keyboard navigation, nested confirmation dialogs, long panels, and restore-to-result behavior.
- Shared CSS overrides can defeat local typography choices -> inspect computed styles and both themes; amend only directly implicated rules with a stated shared-use justification.
- Existing theme-generator and error-handling changes are complete but unarchived -> preserve their contracts and do not archive or rewrite their artifacts as part of this change.
- Fixture-only imagery cannot establish real card readability -> use selectable rules as the durable solution and include representative real card artwork in the later visual review when available.

## Migration Plan

1. Readable foundations: typography, hit areas, semantic surfaces, and focused regression coverage. Gate: no contrast/focus regression and baseline checks pass.
2. Core flow: mode/filter handoff, compact summaries, result order, phone stacking, and reveal-safe text. Gate: all draw and comparison scenarios pass with screenshots at target widths.
3. Supporting flows: collections, sticky panel headers, Settings/theme/error copy, and full regression evidence. Gate: keyboard flows, capacity safety, preferences, and recovery remain intact.

Each increment is a small local checkpoint commit after its relevant checks. No storage migration, new dependency, API rollout, or feature flag is required. Deployment is outside this planning request. If a later deployed increment regresses, revert its scoped implementation commits through the normal review process; persisted data remains compatible. Retain the final test and screenshot evidence with the implementation review.
