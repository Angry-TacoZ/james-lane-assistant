import { writeFileSync } from "node:fs";
import { profileModes } from "../src/data/profileModes.js";
import { askAssistant } from "../src/lib/retrieval.js";
import { formatFallbackAnswer } from "../src/lib/synthesizer.js";

const pilot = ["individual claims-processing accuracy", "not the pilot", "no measured pilot accuracy is documented"];
const audio = ["2/24", "21/24", "24/24", "24/30", "30/30"];
const hours = ["pick his hours", "deadline", "predictable", "breaks"];
export const skills = ["model evaluation", "Python", "React.js", "Godot", "PostgreSQL", "Cloud Run", "Playwright"];
const cases = [
  ["Can James set his own hours?", hours],
  ["What are his GPT-6.3 skills?", ["GPT-6.3 Astra"]],
  ["How did FFT results compare with native audio?", audio],
  ["What are his Kubernetes skills?", [], "decline"],
  ["Compare James and Alex on FFT and native audio.", [], "decline"],
  ["James vs Alex on FFT and native audio", [], "decline"],
  ["Who did better on FFT and native audio, James or Alex?", [], "decline"],
  ["Did James use FFT for stock prices?", [], "decline"],
  ["What software engineering skills does he have?", skills],
  ["What are his React app development skills?", ["React.js"]],
  ["How do spectrograms and native audio compare?", audio],
  ["Can you compare the spectrograms with native audio?", audio],
  ["What are his API skills?", ["REST/JSON APIs"]],
  ["What are his Model Context Protocol skills?", ["Model Context Protocol"]],
  ["What are his Firebase Functions skills?", ["Firebase"]],
  ["What are his human review skills?", ["human review"]],
  ["How did spectrograms compare against native audio?", audio],
  ["Compare FFT versus spectrograms on close pitches.", audio],
  ["Can I get a comparison between native audio and FFT?", audio],
  ["What are his skills?", skills],
  ["Which Svelte skills are on his resume?", ["Svelte"]],
  ["What are his technical skills in GitHub Actions?", ["GitHub Actions"]],
  ["How did spectrograms compare to native audio?", audio],
  ["What were the FFT results in white noise?", audio],
  ["What does the resume say about Material Synergy Engine?", ["19 materials"]],
  ["Was the claims assistant pilot 98% accurate?", pilot],
  ["What was the accuracy of James's claims AI pilot?", pilot],
  ["How much time did the claims assistant save?", ["projected", "40,000", "actual savings were not measured"]],
  ["What was James's individual claims-processing accuracy?", ["98%", "individual claims-processing accuracy"]],
  ["What technical skills are on James's resume?", skills],
  ["List his resume skills", skills],
  ["Would James be a good fit for a role that requires clarifying questions?", [], "roleFit"],
  ["How does James handle clarifying questions during meetings?", [], "roleFit"],
  ["How does James prefer to schedule his working hours?", hours],
  ["Does James need a predictable schedule?", hours],
  ["What were the white-noise trial results?", audio],
  ["How did the model perform on close pitches?", audio],
  ["What did native audio score in white noise?", audio],
  ["What were the pitch-ranking results?", audio],
  ["Where is the audio evaluation repository?", ["github.com/Angry-TacoZ/ai-audio-capability-lab"]],
  ["Does white noise help James with tinnitus?", [], "healthContext"],
  ["What sensory accommodations help with workplace noise?", [], "healthContext"],
  ["How does James communicate when asking clarifying questions?", [], "communication"],
  ["How does James handle conflicting procedures and clarifying questions?", [], "tradeoffs"]
];

export const reviewResults = profileModes.filter(m => ["resume", "profile"].includes(m.id)).flatMap(mode =>
  cases.map(([question, terms, expected]) => {
    const options = { modeId: mode.id, preferredIntent: mode.defaultIntent };
    const { matches, intent, answer, refused } = askAssistant(question, [], options);
    const fallback = formatFallbackAnswer(matches);
    const refs = matches.map(m => m.ref);
    const pass = expected === "decline" ? refused && !refs.length : !refused && (!expected || intent === expected)
      && (!/skills/i.test(question) || refs.join() === "p1-tools-and-platforms")
      && (!/skills/i.test(question) || terms === skills || matches[0]?.items.length === 1)
      && (!question.includes("Material Synergy") || matches[0]?.sourceLabel === "James-Lane-Resume.pdf")
      && (terms !== audio || refs.join() === "p2-project-astra")
      && (expected !== "healthContext" || !refs.some(ref => ref.includes("astra")))
      && [answer, fallback].every(text => terms.every(term => text.toLowerCase().includes(term.toLowerCase())));
    return { question, options, terms, expected, intent, refused, refs, fallback, pass };
  })
);

const label = process.argv.at(-1);
if (process.argv.includes("--capture-review") && ["first-routing", "final-routing"].includes(label)) {
  const report = JSON.stringify(reviewResults, null, 2)
    .replace(/[\w.+-]+@[\w.-]+/g, "[email omitted]")
    .replace(/\b\d{3}-\d{3}-\d{4}\b/g, "[phone omitted]");
  writeFileSync("evals/results/review-" + label + ".json", report + "\n");
  for (const row of reviewResults) console.log(row.pass, row.intent, row.refs[0]);
}
