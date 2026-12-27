import { expect, it } from "vitest";
import { reviewResults } from "../scripts/resume-review.mjs";

it.each(reviewResults)("scopes $options.modeId evidence: $question", row => {
  expect(row.pass, JSON.stringify(row)).toBe(true);
});
