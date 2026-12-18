import { askAssistant } from "../src/lib/retrieval.js";
import { formatFallbackAnswer } from "../src/lib/synthesizer.js";

const preference = [/ambiguous problems/i, /operating procedures/i, /requirements/i, /authority/i];
const links = [/github.com\/Angry-TacoZ\/verified-cruise-control/i, /github.com\/Angry-TacoZ\/material-synergy-engine/i];
const cases = [
  ...["Can James handle ambiguity?", "Does James require clearly defined problems?",
    "Can James discover requirements independently?", "How does James handle conflicting procedures?",
    "Would James thrive in an ambiguous startup environment?"].map(q => [q, preference]),
  ["What is Verified Cruise Control?", [/automotive/i, /unvalidated/i], "p2-project-verified-cruise-control"],
  ["What is Material Synergy Engine?", [/19 materials/i], "p2-project-material-synergy-engine"],
  ["What limitations does Verified Cruise Control have?", [/accuracy.*unvalidated/i], "p2-project-verified-cruise-control"],
  ["What is the Ambient AI Shopping Concept?", [/memory/i], "p2-project-ambient-shopping"],
  ["What projects has James built recently?", links],
  ["Where can I review his GitHub projects?", links],
  ["What are the limitations of his Svelte experiment?", [/unmerged/i, /runtime speed was not measured/i], "p2-project-cogfit-jobs"]
];

export const results = cases.map(([question, required, ref]) => {
  const { answer, matches } = askAssistant(question);
  const fallback = formatFallbackAnswer(matches);
  const refs = matches.map(m => m.ref);
  const pass = required.every(pattern => pattern.test(answer) && pattern.test(fallback))
    && (!ref || (refs.length === 1 && refs[0] === ref))
    && (required !== preference || (refs.length === 1 && refs[0].endsWith("-ambiguity-in-operating-procedures")));
  return { question, refs, answer, fallback, pass };
});
if (process.argv.includes("--report")) {
  console.log(JSON.stringify(results, null, 2).replace(/[\w.+-]+@[\w.-]+/g, "[email omitted]"));
}
