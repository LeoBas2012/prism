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
  content.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "📎 $1").slice(0, 140);
