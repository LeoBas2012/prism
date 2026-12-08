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
  content
    .replace(/\|\|[\s\S]+?\|\|/g, "▮▮▮")
    .replace(/!\[(:[a-z0-9_]+:)\]\([^)]*\)/g, "$1")
    .replace(/!\[sticker:([^\]]*)\]\([^)]*\)/g, "Sticker $1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, (_, name: string) => (voiceSeconds(name) === null ? `📎 ${name}` : "🎤 Messaggio vocale"))
    // Grassetto, corsivo, barrato e codice: resta il testo. Il singolo _ no, sta nei nomi.
    .replace(/```(?:\w*\n)?([\s\S]*?)```/g, "$1")
    .replace(/(\*\*|__|~~|`|\*)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .slice(0, 140);

/** I vocali si riconoscono dal nome, che porta anche la durata. */
export const voiceName = (seconds: number) => `vocale-${Math.max(1, Math.round(seconds))}s.weba`;
export const voiceSeconds = (name: string) => {
  const match = /^vocale-(\d+)s\.weba$/.exec(name);
  return match ? Number(match[1]) : null;
};

export const mediaKind = (name: string) =>
  /\.(mp3|ogg|wav|m4a|weba)$/i.test(name) ? "audio" : /\.(mp4|webm)$/i.test(name) ? "video" : null;

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
