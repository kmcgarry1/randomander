# EDHREC theme fixtures

Compact excerpts retrieved 2026-11-30 from:
- https://json.edhrec.com/pages/tags.json
- https://json.edhrec.com/pages/commanders/atraxa-praetors-voice.json
- https://json.edhrec.com/pages/tags/aristocrats.json

Catalogue and commander excerpts keep six entries to catch the existing four-badge truncation. Identity routes retain all 32 combinations. Catalogue slug names the illustrative card; url identifies the tag. Test-only malformed and zero-count cases are constructed in tests.

Chromium fetched both catalogue and commander documents from the running app at http://localhost:5173/ with HTTP 200 and readable JSON on 2026-11-30. No proxy or CORS bypass was used.
