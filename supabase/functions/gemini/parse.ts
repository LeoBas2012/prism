/** La domanda in un messaggio che comincia con @gemini; `null` se non lo è. */
export const questionIn = (content: string) => /^@gemini\b[\s,:]*([\s\S]+)$/i.exec(content.trim())?.[1]?.trim() || null;

/** Il testo della risposta di `generateContent`, entro il limite di un messaggio. */
export function answerIn(body: unknown): string | null {
  const parts = (body as { candidates?: { content?: { parts?: { text?: unknown; thought?: boolean }[] } }[] })?.candidates?.[0]?.content?.parts;
  const text = (parts ?? []).filter((p) => !p.thought && typeof p.text === "string").map((p) => p.text).join("").trim();
  return text.length > 4000 ? `${text.slice(0, 3999)}…` : text || null;
}
