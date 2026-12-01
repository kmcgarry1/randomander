# Theme generator verification (2026-11-30)

## Automated checks

- npm run test: 52 files passed; 651 tests passed, four skipped.
- npm run typecheck:test: passed.
- npm run build: passed, including production policy and bundle budgets (95.74 KiB total gzipped JavaScript).
- Focused coverage includes full catalogue decoding, positive associations, all 32 colour routes, cache/cancellation, independent comparison results, stale replies, modal focus, checkbox scope, retry feedback, and unchanged History/Saved.

## Browser checks

Chromium used the existing npm run dev server at localhost:5173 and npm run preview at 127.0.0.1:4173. Commander state was seeded in the browser for repeatable targets; theme requests used live EDHREC. The production preview document was served with the exact CSP from vercel.json via the browser test harness; no CORS bypass was used.

- Zero EDHREC requests before Generate confirmation, including after drawing and opening the dialog.
- Global catalogue and restricted Atraxa requests returned results and Witch-Maw colour-filtered links.
- Restricted Tymna/Thrasios generation used the pair endpoint and returned a Witch-Maw link.
- A simulated HTTP 503 produced visible failure feedback; retry with live networking succeeded.
- Escape dismissed the dialog and restored trigger focus.
- Replacing a partner removed the old result; comparison targets remained distinct.
- No horizontal page overflow at 320px and 390px, with reduced motion enabled.
- Dialog axe checks passed in light and dark modes after correcting Cancel text contrast with an existing surface text token.
- Colourless, Orzhov, Witch-Maw and Five-Color EDHREC destinations were confirmed by their live page headings.

## Release record

The owner authorized production integration changes and then confirmed that no explicit permission has been obtained, describing the project as a limited-scope fan site. This rationale is recorded, but is not evidence of third-party permission or legal review. Implementation checks are complete; release approval remains unresolved. Nothing was pushed or deployed.
