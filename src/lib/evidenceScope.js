// These keys refer to approved categories, not arbitrary facts from visitor input.
const skills = {
  "AI and evaluation": ["ai", "evaluation", "llm", "rag", "human review", "prompt engineering", "copilot", "claude", "gemini", "gpt 6 3", "astra", "muse", "sam"],
  "Agent workflows": ["agent", "agents", "codex", "plugins", "mcp", "model context protocol"],
  "Languages and frameworks": ["programming", "languages", "frameworks", "typescript", "javascript", "python", "react", "svelte", "vite", "fastapi", "django", "framer motion", "html", "css"],
  "Game development and art": ["game", "gaming", "art", "godot", "gdscript", "phaser", "blender", "krita"],
  "Data and platform": ["data", "platform", "cloud", "database", "databases", "sql", "postgresql", "pgvector", "sqlite", "api", "apis", "rest", "json", "firebase", "app check", "hosting", "auth", "cloudflare", "infrastructure"],
  "Quality and delivery": ["testing", "automated", "quality", "delivery", "git", "github actions", "ci cd", "vitest", "playwright", "pytest", "eslint", "secret scanning", "deployment verification", "devops"]
};

export function skillScope(question) {
  if (!/\bskills\b/.test(question) || /\b(soft|interpersonal|leadership|communication)\b/.test(question)) return null;
  const query = " " + question.replace(/-/g, " ") + " ";
  const categories = Object.keys(skills).filter(key => skills[key].some(name => query.includes(" " + name + " ")));
  if (categories.length) return { kind: "specific", categories };
  const remaining = query.replace(/\b(what|which|are|the|list|show|me|his|james|lane|s|technical|skills|on|resume|cv|does|he|have|current|all|of|software|engineering|development|professional|core|key|main|and|tell|about|can|you|summarize|strongest)\b/g, "");
  return { kind: remaining.trim() ? "unknown" : "general" };
}

export const audioTopic = /\b(astra|ai audio capability lab|audio evaluations?|white[ -]noise trials?|close pitches|pitch[ -]ranking|spectrograms?|fft|native audio)\b/;

export function audioScope(question) {
  if (!audioTopic.test(question)) return null;
  const methods = [/\bspectrograms?\b/, /\bfft\b/, /\bnative audio\b/];
  const count = methods.filter(pattern => pattern.test(question)).length;
  const comparison = /\b(compare|comparison|versus|vs|better|worse|outperform)\b/.test(question);
  if (!comparison) {
    if (/\bfft\b/.test(question) && !/\b(audio|astra|pitch|pitches|noise|spectrograms?|frequency|trials?)\b/.test(question)) return "unknown";
    return "project";
  }
  // Only a comparison whose subjects are accounted for by the documented trial.
  const residual = question.replace(/-/g, " ")
    .replace(/\b(spectrograms?|fft|native audio|white noise|close pitches|pitch ranking|gpt 6 3|astra)\b/g, "")
    .replace(/\b(how|do|does|did|were|was|what|are|the|a|an|can|you|i|get|give|me|please|compare|comparison|to|against|versus|vs|with|of|and|between|on|in|for|results?|scores?|perform|performance|experiment|trials?|tests?|better|worse|which|method|methods|outperform|accuracy)\b/g, "");
  return count >= 2 && !residual.trim() ? "comparison" : "unknown";
}
