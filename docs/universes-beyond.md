# Excluding Universes Beyond

Draw exposes **Exclude Universes Beyond** beside **Filters**, even when mode controls are collapsed. It defaults to off. Turn it on to exclude Universes Beyond printings from new Commander and Partner draws, both comparison options, and partner/Background follow-ups. Magic-themed equivalents remain eligible.

The preference survives reloads. In Spark it remains visible and checked according to your preference, but is disabled: it applies only to Commander and Partner. Returning to either mode restores its effect and the **No Universes Beyond** summary chip.

**Retry with previous filters** restores the failed operation's settings, including this preference. **Randomize** uses the filters currently shown. A combined Clear Cache and Retry action also clears cached data before replaying those previous settings. An empty eligible pool does not automatically relax any filter.

History and Saved entries remain intact. The setting affects newly selected cards; it does not remove existing crossover cards from your collections.

Eligibility follows Scryfall's printing classification through `-is:universesbeyond`, not a blacklist of names, sets, or shared card identities. Filtered named partners use an exact-name query with the same restriction, so an unrestricted named-response cache cannot bypass it.
