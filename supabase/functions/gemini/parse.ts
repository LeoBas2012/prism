/** La domanda in un messaggio che comincia con @gemini; `null` se non lo è. */
export const questionIn = (content: string) => /^@gemini\b[\s,:]*([\s\S]+)$/i.exec(content.trim())?.[1]?.trim() || null;

/** Il testo della risposta di `generateContent`, entro il limite di un messaggio. */
export function answerIn(body: unknown): string | null {
  const parts = (body as { candidates?: { content?: { parts?: { text?: unknown; thought?: boolean }[] } }[] })?.candidates?.[0]?.content?.parts;
  const text = (parts ?? []).filter((p) => !p.thought && typeof p.text === "string").map((p) => p.text).join("").trim();
  return text.length > 4000 ? `${text.slice(0, 3999)}…` : text || null;
}

export interface Line {
  who: string;
  text: string;
}

/** Un messaggio com'è per il modello: niente indirizzi dei file, a capo e spazi ridotti, lunghezza limitata. */
export const lineOf = (who: string, content: string): Line => ({
  who,
  text: content.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "[$1]").replace(/\s+/g, " ").trim().slice(0, 1200),
});

/** La discussione recente (dal più vecchio) e, se c'è, il messaggio a cui si risponde. Se è troppo lunga si tengono i messaggi più nuovi. */
export function conversation(o: { history: Line[]; replied: Line | null; asker: string; question: string }, limit = 12000): string {
  const tail = [`${o.replied ? `Messaggio a cui ${o.asker} sta rispondendo, scritto da ${o.replied.who}: "${o.replied.text}"\n\n` : ""}Domanda di ${o.asker}: ${o.question}`];
  let room = limit - tail[0]!.length;
  const lines: string[] = [];
  for (const l of [...o.history].reverse()) {
    const line = `[${l.who}]: ${l.text}`;
    if (line.length + 1 > room) break;
    room -= line.length + 1;
    lines.unshift(line);
  }
  return `${lines.length ? `Discussione recente, dal più vecchio:\n${lines.join("\n")}\n\n` : ""}${tail[0]}`;
}

/** Il dialogo con il contatto Gemini come turni alternati (utente/modello), l'ultimo è la domanda. */
export function turns(history: { bot: boolean; text: string }[], question: string) {
  const out: { role: "user" | "model"; parts: { text: string }[] }[] = [];
  for (const m of [...history, { bot: false, text: question }]) {
    const role = m.bot ? "model" : "user";
    const last = out.at(-1);
    if (last?.role === role) last.parts[0]!.text += `\n${m.text}`;
    else if (out.length > 0 || role === "user") out.push({ role, parts: [{ text: m.text }] });
  }
  return out;
}
