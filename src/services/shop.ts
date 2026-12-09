/** Negozio: temi e cornici sono solo dati (colori e numeri), mai CSS o indirizzi. */
export interface Theme {
  accent: string;
  /** Tinta dei pannelli; "" = quella di Prism. */
  tint: string;
  glass: number;
  from: string;
  to: string;
}

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (v: unknown): v is string => typeof v === "string" && HEX.test(v);

export function parseTheme(data: unknown): Theme | null {
  const d = data as Record<string, unknown> | null;
  if (!d || typeof d !== "object") return null;
  const { accent, tint, glass, from, to } = d;
  if (!hex(accent) || !hex(from) || !hex(to)) return null;
  if (tint !== "" && !hex(tint)) return null;
  if (typeof glass !== "number" || !Number.isInteger(glass) || glass < 0 || glass > 100) return null;
  return { accent, tint: tint as string, glass, from, to };
}

/** Cornice: da 2 a 4 colori e, facoltativo, `spin`; è il testo salvato in `profiles.frame`. */
const FRAME = /^(#[0-9a-f]{6},){1,3}#[0-9a-f]{6}(,spin)?$/i;

export const frameText = (colors: string[], spin: boolean) => colors.join(",") + (spin ? ",spin" : "");

export function parseFrame(data: unknown): { colors: string[]; spin: boolean } | null {
  const d = data as { colors?: unknown; spin?: unknown } | null;
  if (!d || !Array.isArray(d.colors) || d.colors.length < 2 || d.colors.length > 4 || !d.colors.every(hex)) return null;
  return { colors: d.colors as string[], spin: d.spin === true };
}

/** Stile dell'anello per il testo di `profiles.frame`; null se non è una cornice valida. */
export function frameCss(frame: string | undefined): { background: string; animation?: string } | null {
  if (!frame || !FRAME.test(frame)) return null;
  const parts = frame.split(",");
  const spin = parts[parts.length - 1] === "spin";
  const colors = spin ? parts.slice(0, -1) : parts;
  return { background: `conic-gradient(${[...colors, colors[0]].join(", ")})`, ...(spin && { animation: "spin 4s linear infinite" }) };
}

const DEFAULT: Theme = { accent: "#8b5cf6", tint: "", glass: 45, from: "#4c1d95", to: "#0e7490" };

/** Un colore di un tema Discord: #rgb, #rrggbb, #rrggbbaa o rgb()/rgba(); altro = null. */
function toHex(value: string): string | null {
  const v = value.trim().toLowerCase().replace(/\s*!important$/, "");
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) return "#" + [...m[1]!].map((c) => c + c).join("");
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(v);
  if (m) return "#" + m[1];
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/.exec(v);
  if (rgb) return "#" + [rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("");
  return null;
}

const ACCENT_VARS = ["brand-experiment", "brand-500", "brand", "accent", "accent-color", "main-color", "primary-color", "color-accent", "blurple"];
const BG_VARS = ["background-secondary", "background-primary", "background-tertiary", "bg-secondary", "bg-primary", "bg-tertiary", "main-bg", "background"];

/** Dei temi BetterDiscord si leggono solo i colori delle variabili: il resto del CSS parla di nomi che Prism non ha. */
export function fromBetterDiscord(css: string): { name: string; author: string; theme: Theme } | null {
  const vars = new Map<string, string>();
  for (const m of css.matchAll(/--([\w-]+)\s*:\s*([^;}]+)/g)) {
    const color = toHex(m[2]!);
    if (color && !vars.has(m[1]!.toLowerCase())) vars.set(m[1]!.toLowerCase(), color);
  }
  const pick = (names: string[]) => names.map((n) => vars.get(n)).find(Boolean);
  const accent = pick(ACCENT_VARS);
  const backgrounds = BG_VARS.map((n) => vars.get(n)).filter((c): c is string => !!c);
  if (!accent && !backgrounds.length) return null;
  const meta = (key: string) => new RegExp(`@${key}\\s+([^\\r\\n*]+)`, "i").exec(css)?.[1]?.trim();
  return {
    name: (meta("name") || "Tema importato").slice(0, 30),
    author: (meta("author") || "").slice(0, 40),
    theme: {
      ...DEFAULT,
      accent: accent ?? DEFAULT.accent,
      tint: backgrounds[0] ?? "",
      from: backgrounds[1] ?? backgrounds[0] ?? DEFAULT.from,
      to: backgrounds[2] ?? backgrounds[0] ?? DEFAULT.to,
    },
  };
}

/** CSS personalizzato solo locale: niente richieste esterne, niente file, niente escape; null = rifiutato. */
export function safeCss(css: string): string | null {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  if (clean.length > 20_000 || /\\/.test(clean)) return null;
  if (/@import|@font-face|@namespace|url\s*\(|image-set\s*\(|src\s*\(|expression\s*\(|javascript:|behaviou?r\s*:|-moz-binding/i.test(clean)) return null;
  return clean;
}

export const STATUS_FOR = { "30m": "30 minuti", "1h": "1 ora", "4h": "4 ore", today: "Oggi", never: "Sempre" } as const;
export type StatusFor = keyof typeof STATUS_FOR;

export function untilFor(choice: StatusFor, now = new Date()): string | null {
  if (choice === "never") return null;
  if (choice === "today") return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
  const minutes = { "30m": 30, "1h": 60, "4h": 240 }[choice];
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

/** Lo stato scaduto non si mostra più. */
export const statusActive = (text: string | undefined, until: string | null | undefined, now = Date.now()) =>
  until && new Date(until).getTime() <= now ? "" : (text ?? "");
