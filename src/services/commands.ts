import { CATALOG } from "../../supabase/functions/_shared/bots/catalog.ts";

export const COMMANDS = [
  { name: "/dado", help: "/dado oppure /dado 2d20" },
  { name: "/moneta", help: "testa o croce" },
  { name: "/sondaggio", help: "/sondaggio Domanda | prima | seconda" },
  { name: "/lavagna", help: "disegnare e scrivere insieme" },
  { name: "/tris", help: "sfida a tris" },
  { name: "/scacchi", help: "partita a scacchi" },
  { name: "/youtube", help: "guardare o ascoltare insieme" },
  // I bot: li esegue il server (funzione `bots`).
  ...CATALOG.map((c) => ({ name: `/${c.name}`, help: c.help })),
];

export const NUMBERS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣"];

export type Command = { content: string; reactions?: string[] } | { error: string };

/** `null` se non è un comando: il testo parte com'è. */
export function runCommand(text: string, random = Math.random): Command | null {
  const match = /^(\/dado|\/moneta|\/sondaggio)(?:\s+([\s\S]*))?$/.exec(text);
  if (!match) return null;
  const [, name, args = ""] = match;
  if (name === "/moneta") return { content: `🪙 ${random() < 0.5 ? "Testa" : "Croce"}` };
  if (name === "/dado") {
    const dice = /^(?:(\d{0,2})d)?(\d{1,4})?$/i.exec(args.trim());
    const count = Number(dice?.[1] || 1);
    const sides = Number(dice?.[2] || 6);
    if (!dice || count < 1 || count > 20 || sides < 2) return { error: "Scrivi per esempio /dado 2d20 (massimo 20 dadi)." };
    const rolls = Array.from({ length: count }, () => 1 + Math.floor(random() * sides));
    const total = count > 1 ? ` = **${rolls.reduce((a, b) => a + b, 0)}**` : "";
    return { content: `🎲 ${count}d${sides}: ${rolls.join(" + ")}${total}` };
  }
  const [question, ...options] = args.split("|").map((p) => p.trim()).filter(Boolean);
  if (!question || options.length < 2 || options.length > NUMBERS.length) return { error: "Scrivi: /sondaggio Domanda | prima | seconda (da 2 a 9 risposte)." };
  return {
    content: `📊 **${question}**\n${options.map((o, i) => `${NUMBERS[i]} ${o}`).join("\n")}`,
    reactions: NUMBERS.slice(0, options.length),
  };
}
