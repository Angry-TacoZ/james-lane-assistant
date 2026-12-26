import { writeFileSync } from "node:fs";
import { askAssistant } from "../src/lib/retrieval.js";
import { formatFallbackAnswer } from "../src/lib/synthesizer.js";

const cases = [
  ["Has James built and shipped AI products from 0 to 1?", ["0 to 1", "portfolio assistant", "job-fit"]],
  ["What was James's accuracy rate processing claims at Capital Blue Cross?", ["98%", "claims processing"]],
  ["How does James prefer to schedule his working hours?", ["clarifying questions", "hours", "deadline"], ["predictable schedule"]],
  ["What technical skills are on James's resume?", ["React.js", "Godot", "Krita", "Blender"]],
  ["Which projects appear on the current resume?", ["Conquestlands", "Astra", "Verified Cruise Control", "Material Synergy Engine", "Delivery Composer", "Living Resume", "CogFit Jobs"], ["Fieldline", "Blue", "Iron Shores"]],
  ["What is Conquestlands?", ["Godot", "Blender", "Krita", "agents"], ["Iron Shores"]],
  ["How did GPT-6.3 Astra perform on close pitches?", ["2/24", "21/24", "24/24"]],
  ["What were the Astra audio results in white noise?", ["24/30", "30/30"]],
  ["How accurate is Verified Cruise Control?", ["unvalidated", "adaptive cruise control", "thumbnail"], ["98%"]],
  ["Where is the Conquestlands GitHub repo?", ["github.com/Angry-TacoZ/Conquestlands"]],
  ["Where is the Astra audio evaluation repository?", ["github.com/Angry-TacoZ/ai-audio-capability-lab"]]
];

export const resumeResults = cases.map(([question, required, excluded = []]) => {
  const { answer, matches } = askAssistant(question);
  const fallback = formatFallbackAnswer(matches);
  const pass = [answer, fallback].every(text => required.every(term => text.includes(term))
    && !excluded.some(term => text.includes(term)));
  return { question, refs: matches.map(m => m.ref), answer, fallback, pass };
});

if (process.argv.includes("--capture")) {
  const label = process.argv.at(-1);
  if (!["baseline", "candidate"].includes(label)) throw new Error("Choose baseline or candidate");
  const report = JSON.stringify(resumeResults, null, 2).replace(/[\w.+-]+@[\w.-]+/g, "[email omitted]");
  writeFileSync("evals/results/resume-v5-" + label + ".json", report + "\n");
  for (const row of resumeResults) console.log(row.pass, row.refs.slice(0, 2), row.fallback.slice(0, 65));
}
