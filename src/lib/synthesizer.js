export const SYNTHESIS_ENDPOINT = import.meta.env.VITE_SYNTHESIZE_URL || "/api/synthesize";

export function canUseRemoteSynthesis(hostname) {
  return hostname !== "127.0.0.1" && hostname !== "localhost";
}

export async function synthesize(question, retrievedMatches, options = {}) {
  try {
    // Respect the Function's eight-item limit without truncating the project index.
    const matches = retrievedMatches.flatMap(match => {
      if (match.ref !== "live-project-links-index") return [match];
      const parts = [];
      for (let i = 0; i < match.items.length; i += 8) {
        parts.push({ ...match, items: match.items.slice(i, i + 8) });
      }
      return parts;
    });
    const response = await fetch(SYNTHESIS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, matches, mode: options.mode ?? null })
    });

    if (!response.ok) {
      console.error("Function error:", response.status);
      return formatFallbackAnswer(retrievedMatches);
    }

    const data = await response.json();
    return data.answer ?? formatFallbackAnswer(retrievedMatches);
  } catch (err) {
    console.error("Synthesizer fetch failed:", err);
    return formatFallbackAnswer(retrievedMatches);
  }
}

export function formatFallbackAnswer(retrievedMatches) {
  return retrievedMatches
    .map((match) => {
      const facts = match.items
        .map((item) => item.trim())
        .filter((item) => item && !item.endsWith(":"))
        .slice(0, match.ref === "p1-tools-and-platforms" ? undefined : 3);

      return facts.length ? `${match.title}: ${facts.join(" ")}` : match.title;
    })
    .join("\n\n");
}
