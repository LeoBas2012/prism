import { mentionPattern } from "./mentions.ts";

/** Cosa fare per un messaggio altrui: suonare se non lo sto guardando, notificare DM e menzioni se sono altrove. */
export function alertFor(m: { content: string; dm: boolean; open: boolean; focused: boolean; myName: string }) {
  return {
    sound: !m.focused || !m.open,
    notify: !m.focused && (m.dm || mentionPattern([m.myName])!.test(m.content)),
  };
}

/** Testo della notifica: degli allegati resta il nome, non l'URL. */
export const preview = (content: string) =>
  (content.startsWith("e2e1:") ? "🔒 Messaggio cifrato" : content)
    .replace(/\|\|[\s\S]+?\|\|/g, "▮▮▮")
    .replace(/!\[(:[a-z0-9_]+:)\]\([^)]*\)/g, "$1")
    .replace(/!\[sticker:([^\]]*)\]\([^)]*\)/g, "Sticker $1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, (_, name: string) => (voiceSeconds(name) === null ? `📎 ${name}` : "🎤 Messaggio vocale"))
    // Grassetto, corsivo, barrato e codice: resta il testo. Il singolo _ no, sta nei nomi.
    .replace(/```(?:\w*\n)?([\s\S]*?)```/g, "$1")
    .replace(/(\*\*|__|~~|`|\*)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .slice(0, 140);

/** I vocali si riconoscono dal nome, che porta anche la durata. */
export const voiceName = (seconds: number, wave = "") => `vocale-${Math.max(1, Math.round(seconds))}s${wave && `-${wave}`}.weba`;
const VOICE = /^vocale-(\d+)s(?:-([0-9a-z]{32}))?\.weba$/;
export const voiceSeconds = (name: string) => {
  const match = VOICE.exec(name);
  return match ? Number(match[1]) : null;
};

/** Dai livelli misurati durante la registrazione a 32 cifre (0-z): l'altezza di ogni barretta. */
export function waveOf(levels: number[]): string {
  const top = Math.max(...levels, 0.0001);
  return Array.from({ length: 32 }, (_, i) => {
    const part = levels.slice(Math.floor((i * levels.length) / 32), Math.max(Math.floor(((i + 1) * levels.length) / 32), Math.floor((i * levels.length) / 32) + 1));
    return Math.min(35, Math.round(((part.length ? Math.max(...part) : 0) / top) * 35)).toString(36);
  }).join("");
}

/** Altezze da 0 a 1; senza forma d'onda (vocali vecchi) un disegno fisso ricavato dalla durata. */
export function wave(name: string): number[] {
  const given = VOICE.exec(name)?.[2];
  if (given) return [...given].map((c) => Math.max(0.12, parseInt(c, 36) / 35));
  return Array.from({ length: 32 }, (_, i) => 0.25 + 0.5 * Math.abs(Math.sin(i * 1.7 + (voiceSeconds(name) ?? 1))));
}

export const mediaKind = (name: string) =>
  /\.(mp3|ogg|wav|m4a|weba)$/i.test(name) ? "audio" : /\.(mp4|webm)$/i.test(name) ? "video" : null;

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
