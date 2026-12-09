/** Lingue dell'interfaccia. L'italiano è la lingua dei testi nel codice: le altre sono dizionari "italiano → lingua" (src/i18n). */
export const LANGS = { it: "Italiano", en: "English", es: "Español", fr: "Français", de: "Deutsch", pt: "Português" } as const;
export type Lang = keyof typeof LANGS;

/** "auto" segue la lingua del sistema (italiano se non è tra quelle disponibili). */
export function resolveLang(setting: string, system: string = globalThis.navigator?.language ?? "it"): Lang {
  if (setting in LANGS) return setting as Lang;
  const short = system.slice(0, 2).toLowerCase();
  return short in LANGS ? (short as Lang) : "it";
}

export type Dict = Record<string, string>;
export interface Matcher {
  exact: Map<string, string>;
  /** Chiavi con `{}`: il testo variabile (un nome, un numero) si copia nello stesso ordine. */
  patterns: { re: RegExp; to: string }[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function compile(dict: Dict): Matcher {
  const exact = new Map<string, string>();
  const patterns: Matcher["patterns"] = [];
  for (const [from, to] of Object.entries(dict)) {
    if (!from.includes("{}")) exact.set(from, to);
    else patterns.push({ re: new RegExp(`^${from.split("{}").map(escape).join("(.+?)")}$`), to });
  }
  return { exact, patterns };
}

/** Il testo tradotto, con gli spazi di prima e di dopo; `null` se non c'è in dizionario. */
export function translate(text: string, m: Matcher): string | null {
  const core = text.trim();
  if (!core) return null;
  // Gli errori arrivano come "Error: testo": si traduce il testo e si toglie il prefisso inglese.
  const prefixed = /^(?:Error|Errore): /.exec(core);
  const body = prefixed ? core.slice(prefixed[0].length) : core;
  let out = m.exact.get(body);
  if (out === undefined) {
    for (const { re, to } of m.patterns) {
      const hit = re.exec(body);
      if (hit) {
        let i = 0;
        out = to.replace(/\{\}/g, () => hit[++i] ?? "");
        break;
      }
    }
  }
  if (out === undefined) return null;
  return text.slice(0, text.indexOf(core)) + out + text.slice(text.indexOf(core) + core.length);
}
