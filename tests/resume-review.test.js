import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { sourceCorpus } from "../src/data/resumeCorpus.js";
import { askAssistant } from "../src/lib/retrieval.js";
import { synthesize } from "../src/lib/synthesizer.js";
import { reviewResults } from "../scripts/resume-review.mjs";
import allowlist from "../functions/approved-source-allowlist.json";

const { fallbackFormat, isValidMatch } = createRequire(import.meta.url)("../functions/index.js")._test;

describe("V5 review", () => {
  it("matches every approved title, item and source label without stale or duplicate refs", () => {
    expect(allowlist.refCount).toBe(sourceCorpus.length);
    expect(Object.keys(allowlist.refs).sort()).toEqual(sourceCorpus.map(s => s.id).sort());
    for (const { id, title, sourceLabel, referenceLabel, items } of sourceCorpus) {
      expect(allowlist.refs[id]).toEqual({
        title, sourceLabel, referenceLabel,
        items: [...new Set([title, ...items, "Supporting resources:"].map(item => item.trim()))]
      });
    }
  });

  it.each(reviewResults)("$options.modeId: $question", async ({ question, options, pass, terms, refs }) => {
    expect(pass).toBe(true);
    const { matches, intent, answer } = askAssistant(question, [], options);
    if (/clarifying questions/.test(question) && ["roleFit", "communication"].includes(intent)) {
      expect(answer).toContain("one clear question");
      expect(answer).not.toMatch(/claims processing|weak fit/i);
    }
    if (/claims/i.test(question)) expect(refs).toEqual(["p2-exp-capital-blue-cross"]);
    if (/skills/.test(question)) expect(refs).toEqual(["p1-tools-and-platforms"]);
    if (/audio evaluation repository/.test(question)) expect(refs).toEqual(["github-project-astra"]);
    if (!terms.length) return;

    const request = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", request);
    try {
      const local = await synthesize(question, matches, { mode: options.modeId });
      const sent = JSON.parse(request.mock.calls[0][1].body);
      expect(sent).toEqual({ question, matches, mode: options.modeId });
      expect(sent.matches.every(isValidMatch)).toBe(true);
      for (const output of [local, fallbackFormat(sent.matches), sent.matches.flatMap(m => m.items).join(" ")]) {
        for (const term of terms) expect(output.toLowerCase()).toContain(term.toLowerCase());
      }
    } finally {
      vi.unstubAllGlobals();
      log.mockRestore();
    }
  });

  it.each(["Which databases does James use, PostgreSQL or SQLite?", "Which database skills are on his resume?"])("keeps %s selective", question => {
    const { answer } = askAssistant(question);
    expect(answer).toContain("PostgreSQL");
    expect(answer).not.toMatch(/Godot|Krita|Playwright/);
  });

  it.each(["What accommodations help James ask clarifying questions?", "What helps James with sensory overload from workplace noise?"])("protects accommodation intent: %s", question => {
    const { intent, matches } = askAssistant(question);
    expect(intent).toBe("healthContext");
    expect(matches.some(m => /astra|p1-how-i-work/.test(m.ref))).toBe(false);
  });

  it("keeps historical details out of PDF evidence", () => {
    const pdf = sourceCorpus.filter(s => s.group === "resume-pdf");
    expect(pdf.flatMap(s => s.items).join(" ")).not.toMatch(/19 materials|34\.46|unmerged|optional extensions|seven local UI checks|runtime speed/i);
    for (const s of pdf) expect(s.referenceLabel).toBe("Page " + s.page);
  });
});
