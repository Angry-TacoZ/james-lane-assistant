import { describe, expect, it } from "vitest";
import { askAssistant } from "../src/lib/retrieval.js";
import { retrievalEvaluationCases } from "../scripts/retrieval-evaluation-cases.mjs";

import { results } from "../scripts/profile-check.mjs";
import { resumeResults } from "../scripts/resume-v5-check.mjs";
import { synthesize } from "../src/lib/synthesizer.js";
import { vi } from "vitest";
import { createRequire } from "node:module";
const { isValidMatch } = createRequire(import.meta.url)("../functions/index.js")._test;

describe("retrieval evaluation cases", () => {
  it.each(resumeResults)("grounds resume answers and fallback: $question", ({ question, pass }) => {
    expect(pass).toBe(true);
    const { matches } = askAssistant(question);
    expect(matches).toHaveLength(1);
    expect(isValidMatch(matches[0])).toBe(true);
  });

  it.each(["Which projects appear on the current resume?", "What projects are on his résumé?", "List the projects on James's resume."])("limits %s to the seven PDF projects", question => {
    const { matches, answer } = askAssistant(question);
    expect(matches.map(m => m.ref)).toEqual(["p2-selected-projects"]);
    for (const name of ["Conquestlands", "GPT-6.3 Astra Audio Evaluations", "Verified Cruise Control", "Material Synergy Engine", "Delivery Composer", "Living Resume / Recruiter Assistant", "CogFit Jobs"]) {
      expect(answer).toContain(name);
    }
    expect(answer).not.toMatch(/Blue|Fieldline|Iron Shores|LQRI/i);
  });

  it.each(["What projects has James built recently?", "Show me his latest projects", "What are James's recent projects?"])("does not infer chronology for %s", question => {
    const { matches, answer } = askAssistant(question);
    expect(matches.map(m => m.ref)).toEqual(["portfolio-chronology"]);
    expect(answer).toContain("does not establish which projects were built most recently");
    expect(answer).not.toMatch(/Blue|Fieldline|Iron Shores|LQRI|Delivery Composer/i);
  });

  it("sends the full project index within Function limits", async () => {
    const question = "Where can I review his GitHub projects?";
    const { matches } = askAssistant(question);
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetch);
    try {
      await synthesize(question, matches);
      const sent = JSON.parse(fetch.mock.calls[0][1].body).matches;
      expect(sent.length).toBeLessThanOrEqual(8);
      expect(sent.every(isValidMatch)).toBe(true);
      expect(sent.flatMap(m => m.items)).toEqual(matches.flatMap(m => m.items));
      expect(isValidMatch({ ...sent[0], items: ["unapproved"] })).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each(results)("grounds the answer and fallback: $question", ({ pass }) => {
    expect(pass).toBe(true);
  });

  it.each(["Verified Cruise Control", "Material Synergy Engine"])("sends only %s evidence to synthesis", async (name) => {
    const question = "What is " + name + "?";
    const { matches } = askAssistant(question);
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetch);
    try {
      await synthesize(question, matches);
      expect(JSON.parse(fetch.mock.calls[0][1].body).matches.map(m => m.title)).toEqual([name]);
    } finally {
      vi.unstubAllGlobals();
    }
    const slug = name.toLowerCase().replaceAll(" ", "-");
    expect(askAssistant("Where is the GitHub repository for " + name + "?").answer)
      .toContain("https://github.com/Angry-TacoZ/" + slug);
  });

  it.each(["What did James do at Capital Blue Cross despite ambiguity?", "Is James qualified for work involving ambiguity?", "How does Verified Cruise Control handle ambiguity?"])("does not substitute work preferences for %s", question => {
    expect(askAssistant(question).answer).not.toContain("James loves solving ambiguous problems");
  });

  it.each(retrievalEvaluationCases)("routes $name to the expected approved sources", (evaluationCase) => {
    const response = askAssistant(evaluationCase.question, [], evaluationCase.options);
    const refs = response.matches.map((match) => match.ref);

    expect(response.refused).toBe(false);
    expect(response.intent).toBe(evaluationCase.expectedIntent);
    expect(refs[0]).toBe(evaluationCase.expectedFirstRef);

    for (const ref of evaluationCase.requiredRefs) {
      expect(refs).toContain(ref);
    }

    for (const ref of evaluationCase.forbiddenRefs) {
      expect(refs).not.toContain(ref);
    }
  });
});
