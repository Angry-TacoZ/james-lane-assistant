# December profile retrieval comparison

On Node 24.13.1, run `npm ci`, then `npx vite-node scripts/profile-check.mjs --report` on candidate 2949fa4. For baseline e5f75c5 use the same script copied into scripts/ in a separate checkout. The security-only commit 36456cc was present during baseline collection; it does not affect browser retrieval. No provider, network synthesis or model judgments. One deterministic pass per version.

See [baseline](results/profile-baseline.json) and [candidate](results/profile-candidate.json). The same 12 questions scored 0/12 and 12/12 respectively. Passing requires all specified facts in both retrieval and browser fallback, and exclusive evidence for individual projects and procedure questions. A failed baseline can still have a correct first hit. The baseline refusal email is redacted.

After the first candidate included an unrelated health source on the startup question, the procedure cases also required source exclusivity. All five already failed the original baseline fact checks, so this stricter check cannot change their baseline outcomes. The candidate now limits these answers to the procedural distinction. This may omit broader context on compound questions. These are focused regression cases, not a general accuracy estimate.
