## Evidence routing (#30)

44 fixed prompts in Profile and Resume, one deterministic run each on Node 24.13.1:
[baseline 841bbc3](results/review-first-routing.json) 36/88;
[candidate 1ee9422](results/review-final-routing.json) 88/88. 52 changed from fail to pass, none regressed.
The checks in [resume-review.mjs](../scripts/resume-review.mjs) require specified terms in both local answers
and formatted fallbacks, plus case-specific routing, evidence or refusal checks. Some cases check intent only.
These examples guided development. They do not measure accuracy on unseen questions or live Claude answers.
No paid requests. No model or network latency measurement.

In separate checkouts of those commits run `npm ci` in each. Copy the candidate's
`scripts/resume-review.mjs` unchanged into the baseline scripts directory.
Run `npx vite-node scripts/resume-review.mjs --capture-review first-routing` on the baseline
and replace `first-routing` with `final-routing` on the candidate. Compare the JSON rows by question and mode.

## December V5 resume

Baseline 0513d53 [results](results/resume-v5-baseline.json): 0/11. Candidate aa950de [results](results/resume-v5-candidate.json): 11/11. This measures coverage of the **new** resume, not general accuracy. For example, the old list correctly reflected the old PDF but omitted two new projects. White-noise questions previously returned unrelated health context.

Use Node 24.13.1 and npm ci in separate checkouts. Copy scripts/resume-v5-check.mjs from the candidate into the baseline checkout. Run `npx vite-node scripts/resume-v5-check.mjs --capture baseline` there and substitute `candidate` in the candidate checkout. One deterministic pass per revision, no network synthesis or provider cost. Each fixed question requires the listed terms and rejects exclusions in both the retrieved text and browser fallback. The candidate tests also check a single server-approved source per case. Compound prompts and live Claude wording are not evaluated.

# December profile retrieval comparison

On Node 24.13.1, run `npm ci`, then `npx vite-node scripts/profile-check.mjs --report` on candidate 2949fa4. For baseline e5f75c5 use the same script copied into scripts/ in a separate checkout. The security-only commit 36456cc was present during baseline collection; it does not affect browser retrieval. No provider, network synthesis or model judgments. One deterministic pass per version.

See [baseline](results/profile-baseline.json) and [candidate](results/profile-candidate.json). The same 12 questions scored 0/12 and 12/12 respectively. Passing requires all specified facts in both retrieval and browser fallback, and exclusive evidence for individual projects and procedure questions. A failed baseline can still have a correct first hit. The baseline refusal email is redacted.

After the first candidate included an unrelated health source on the startup question, the procedure cases also required source exclusivity. All five already failed the original baseline fact checks, so this stricter check cannot change their baseline outcomes. The candidate now limits these answers to the procedural distinction. This may omit broader context on compound questions. These are focused regression cases, not a general accuracy estimate.
