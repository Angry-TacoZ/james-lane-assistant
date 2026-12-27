import { describe, expect, it } from "vitest";
import { sourceCorpus } from "../src/data/resumeCorpus.js";
import { askAssistant } from "../src/lib/retrieval.js";
import { profileModes } from "../src/data/profileModes.js";
import allowlist from "../functions/approved-source-allowlist.json";

describe("V5 review", () => {
  it.each(["How flexible is his schedule?", "What is James's work schedule?"])("isolates work preferences: %s", question => {
    const modes = profileModes.filter(m => ["profile", "resume"].includes(m.id));
    for (const mode of [null, ...modes]) {
      const { matches } = askAssistant(question, [], { modeId: mode?.id, preferredIntent: mode?.defaultIntent });
      expect(matches.map(m => m.ref)).toEqual(["work-design-hours"]);
      expect(matches[0].items.join(" ")).toContain("deadline");
    }
  });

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

  it("keeps historical details out of PDF evidence", () => {
    const pdf = sourceCorpus.filter(s => s.group === "resume-pdf");
    expect(pdf.find(s => s.id === "p2-project-material-synergy-engine")?.items.join(" ")).toContain("19 materials");
    const delivery = pdf.find(s => s.id === "p1-project-delivery-composer").items.join(" ");
    expect(delivery).toContain("rerun the evaluation");
    expect(delivery).not.toContain("linked re-evaluation");
    expect(pdf.flatMap(s => s.items).join(" ")).not.toMatch(/34\.46|unmerged|optional extensions|seven local UI checks|runtime speed/i);
    for (const s of pdf) expect(s.referenceLabel).toBe("Page " + s.page);
  });
});
