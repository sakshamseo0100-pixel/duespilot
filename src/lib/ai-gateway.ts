// Thin client for Vercel's AI Gateway (OpenAI-compatible chat completions).
// Used by the in-dashboard AI assistant (src/app/api/ai/assistant/route.ts)
// to turn a question + a digest of the org's own real data into a plain-
// language answer. Never used to invent data — the caller is responsible
// for grounding every answer in rows actually read from the database.
const AI_GATEWAY_URL = "https://ai-gateway.vercel.sh/v1/chat/completions";
const MODEL = "anthropic/claude-haiku-5.5";

export class AiNotConfiguredError extends Error {
  constructor() {
    super("AI_GATEWAY_API_KEY is not set");
    this.name = "AiNotConfiguredError";
  }
}

export async function askAi(systemPrompt: string, userMessage: string): Promise<string> {
  const apiKey = process.env.AI_GATEWAY_API_KEY;
  if (!apiKey) throw new AiNotConfiguredError();

  const res = await fetch(AI_GATEWAY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: 500,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`AI Gateway request failed (${res.status}): ${text.slice(0, 300)}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("AI Gateway returned an empty response");
  }
  return content.trim();
}
