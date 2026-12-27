## Resume routing review

Using Node 24 and npm ci, run `npx vite-node scripts/resume-review.mjs --capture-review final-routing` on 795c788. For 2f84922 copy the candidate script into that checkout and use first-routing (saved here as original-routing). One deterministic pass, no provider calls. Same criteria as below, requiring single-category retrieval for named skills.

36 questions x Profile and Resume: [original](results/review-original-routing.json) 58/72, [candidate](results/review-final-routing.json) 72/72. The earlier 32-question [baseline](results/review-before-routing.json) 54/64 and [intermediate](results/review-after-routing.json) 64/64 predate reviewer probes that exposed false matches on engineering and app. The intermediate working copy was not committed. The final set does not cover the later failures for GPT-6.3 skills or comparisons with "results" between method and verb. No claim about live synthesis.

## V5 follow-up: skills, audio and source attribution

25 prompts in Profile and Resume. [88c0fd2 baseline](results/review-before-nits.json) passed 38/50; [5f59d99 candidate](results/review-after-nits.json) passed 50/50. Use Node 24, npm ci and scripts/resume-review.mjs from 5f59d99 on both revisions. Run `npx vite-node scripts/resume-review.mjs --capture-review before-nits` on baseline and substitute `after-nits` on candidate. Same deterministic scoring as below plus source restrictions and single-category checks. No live model calls. The original 38 cases stayed green. Separate review found uncovered API and Model Context Protocol queries and comparisons using "against"; these are not counted as passes in this set.

## V5 independent review follow-up

19 questions in both Profile and Resume with actual mode defaults. One deterministic pass each on Node 24.13.1:

| Revision | Passed | Failed | Output |
| --- | ---: | ---: | --- |
| Main 0513d53 | 12 | 26 | [Base](results/review-base.json) |
| Reviewed PR 562945a | 6 | 32 | [Reviewed](results/review-reviewed.json) |
| Fix 66f4a4f | 38 | 0 | [Fixed](results/review-fixed.json) |

Use npm ci in each checkout. Copy scripts/resume-review.mjs from 66f4a4f to each older checkout. Run `npx vite-node scripts/resume-review.mjs --capture-review fixed` substituting base or reviewed as appropriate. Email and phone numbers are redacted. The report saves fallback text, intent, refs and the joint answer/fallback verdict. The script checks required phrases, selected intents, exclusive audio evidence and exclusion of Astra for health questions. An intent pass alone does not establish answer quality. Base and reviewed both missed the combined schedule distinction; only the reviewed revision lost role and meeting routing. The eleven original V5 cases remain separate.

Candidate-only tests additionally inspect submitted matches, server validation, mocked HTTP 503 and Function formatting, provenance and selective retrieval. Playwright submits skills and pilot questions locally on mobile and desktop. No paid calls, provider judgments or general accuracy estimate. Multi-topic conversations and live Claude wording are outside this comparison.

## December V5 resume

Baseline 0513d53 [results](results/resume-v5-baseline.json): 0/11. Candidate a868296 [results](results/resume-v5-candidate.json): 11/11. This measures coverage of the **new** resume, not general accuracy. For example, the old list correctly reflected the old PDF but omitted two new projects. White-noise questions previously returned unrelated health context.

Use Node 24.13.1 and npm ci in separate checkouts. Copy scripts/resume-v5-check.mjs from the candidate into the baseline checkout. Run `npx vite-node scripts/resume-v5-check.mjs --capture baseline` there and substitute `candidate` in the candidate checkout. One deterministic pass per revision, no network synthesis or provider cost. Each fixed question requires the listed terms and rejects exclusions in both the retrieved text and browser fallback. The candidate tests also check a single server-approved source per case. Compound prompts and live Claude wording are not evaluated.

# December profile retrieval comparison

On Node 24.13.1, run `npm ci`, then `npx vite-node scripts/profile-check.mjs --report` on candidate 2949fa4. For baseline e5f75c5 use the same script copied into scripts/ in a separate checkout. The security-only commit 36456cc was present during baseline collection; it does not affect browser retrieval. No provider, network synthesis or model judgments. One deterministic pass per version.

See [baseline](results/profile-baseline.json) and [candidate](results/profile-candidate.json). The same 12 questions scored 0/12 and 12/12 respectively. Passing requires all specified facts in both retrieval and browser fallback, and exclusive evidence for individual projects and procedure questions. A failed baseline can still have a correct first hit. The baseline refusal email is redacted.

After the first candidate included an unrelated health source on the startup question, the procedure cases also required source exclusivity. All five already failed the original baseline fact checks, so this stricter check cannot change their baseline outcomes. The candidate now limits these answers to the procedural distinction. This may omit broader context on compound questions. These are focused regression cases, not a general accuracy estimate.
