/** "ciao da:marco ha:immagine in:generale dopo:2026-12-01" → testo e filtri. */
export type Has = "image" | "link" | "file" | "video" | "audio";
export interface Filters {
  text: string;
  /** Nome utente (da risolvere in id). */
  from?: string;
  /** Nome del canale (da risolvere in id). */
  in?: string;
  has?: Has;
  /** Giorni "AAAA-MM-GG". */
  before?: string;
  after?: string;
}

const KEYS: Record<string, "from" | "in" | "has" | "before" | "after"> = { da: "from", from: "from", in: "in", ha: "has", has: "has", prima: "before", before: "before", dopo: "after", after: "after" };
const HAS: Record<string, Has> = { immagine: "image", immagini: "image", image: "image", link: "link", file: "file", video: "video", audio: "audio", vocale: "audio" };

const validDay = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

export function parseSearch(query: string): Filters {
  const out: Filters = { text: "" };
  const rest: string[] = [];
  // chiave:valore, con il valore anche tra virgolette ("da:\"Mario Rossi\"").
  for (const token of query.match(/[^\s"]+:"[^"]*"|"[^"]*"|\S+/g) ?? []) {
    const m = /^([a-z]+):(?:"([^"]*)"|(.*))$/i.exec(token);
    const key = m && KEYS[m[1]!.toLowerCase()];
    const value = (m?.[2] ?? m?.[3] ?? "").trim();
    if (!key || !value) {
      rest.push(token.replace(/^"|"$/g, ""));
      continue;
    }
    if (key === "has") {
      const has = HAS[value.toLowerCase()];
      if (has) out.has = has;
      else rest.push(token);
    } else if (key === "before" || key === "after") {
      if (validDay(value)) out[key] = value;
      else rest.push(token);
    } else out[key] = value;
  }
  out.text = rest.join(" ").trim();
  return out;
}

const EXTENSIONS: Record<Exclude<Has, "link" | "file">, string[]> = {
  image: ["png", "jpg", "jpeg", "gif", "webp"],
  video: ["mp4", "webm", "mov"],
  audio: ["mp3", "ogg", "wav", "m4a", "weba"],
};

/** Condizione per PostgREST `.or()` sul testo del messaggio (gli allegati sono indirizzi nel testo). */
export function hasCondition(has: Has): string {
  if (has === "link") return "content.ilike.%http%";
  if (has === "file") return "content.ilike.%/storage/v1/object/public/attachments/%";
  return EXTENSIONS[has].map((e) => `content.ilike.%.${e}%`).join(",");
}

export const hasFilters = (f: Filters) => !!(f.from || f.in || f.has || f.before || f.after);
