import { safeCss } from "./shop.ts";

export const FONTS = {
  prism: { label: "Prism", sans: '"Figtree Variable", system-ui, sans-serif', display: '"Sora Variable", system-ui, sans-serif' },
  windows: { label: "Windows", sans: '"Segoe UI", system-ui, sans-serif', display: '"Segoe UI", system-ui, sans-serif' },
  serif: { label: "Libro", sans: "Georgia, Cambria, serif", display: "Georgia, Cambria, serif" },
  mono: { label: "Terminale", sans: '"Cascadia Code", Consolas, monospace', display: '"Cascadia Code", Consolas, monospace' },
  round: { label: "Amichevole", sans: '"Trebuchet MS", "Comic Sans MS", sans-serif', display: '"Trebuchet MS", sans-serif' },
};

export const WAVES = { sine: "Morbido", triangle: "Cristallo", square: "Retrò", sawtooth: "Acceso" };

export const SOUND_GROUPS = { message: "Messaggi", voice: "Vocale (entrate, uscite, microfono)", call: "Squillo delle chiamate" };

export const DEFAULT_LOOK = {
  /** "" = si usa il colore predefinito scelto. */
  customAccent: "",
  /** Tinta dei pannelli; "" = grigio di Prism. */
  tint: "#262626",
  gradientFrom: "#4c1d95",
  gradientTo: "#0e7490",
  font: "prism" as keyof typeof FONTS,
  fontSize: 16,
  /** Arrotondamento degli angoli in percentuale. */
  radius: 100,
  compact: false,
  squareAvatars: false,
  sidebarRight: false,
  sidebarWidth: 16,
  animations: true,
  volume: 50,
  /** Volume dei suoni della soundboard che senti, in percentuale. */
  boardVolume: 70,
  wave: "sine" as keyof typeof WAVES,
  muted: [] as (keyof typeof SOUND_GROUPS)[],
  muteKey: "Ctrl+Shift+KeyM",
  deafenKey: "Ctrl+Shift+KeyD",
  overlayKey: "Ctrl+Shift+KeyO",
  /** CSS personalizzato (già filtrato da `safeCss`). */
  css: "",
  /** Lingua dell'interfaccia: "auto" segue il sistema. */
  lang: "auto" as string,
};
export type Look = typeof DEFAULT_LOOK;

const RADII = { sm: 0.25, md: 0.375, lg: 0.5, xl: 0.75, "2xl": 1, "3xl": 1.5 };
const HEX = /^#[0-9a-f]{6}$/i;

/** Variabili CSS e attributi di `<html>`. Un valore vuoto toglie la variabile. */
export function cssFor(look: Look) {
  const font = FONTS[look.font] ?? FONTS.prism;
  // La tinta si mescola col nero: qualunque colore resta leggibile.
  const tint = (amount: number, base: string) => (HEX.test(look.tint) ? `color-mix(in srgb, ${look.tint} ${amount}%, ${base})` : "");
  return {
    vars: {
      "--font-sans": font.sans,
      "--font-display": font.display,
      "--color-slab": tint(22, "#0c0c0f"),
      "--color-void": tint(14, "#070709"),
      "--sidebar-width": `${look.sidebarWidth}rem`,
      ...Object.fromEntries(Object.entries(RADII).map(([name, rem]) => [`--radius-${name}`, `${(rem * look.radius) / 100}rem`])),
      "font-size": `${look.fontSize}px`,
    } as Record<string, string>,
    attrs: {
      density: look.compact ? "compact" : "",
      avatar: look.squareAvatars ? "square" : "",
      motion: look.animations ? "" : "off",
    },
  };
}

export function applyLook(look: Look) {
  const { vars, attrs } = cssFor(look);
  const root = document.documentElement;
  for (const [name, value] of Object.entries(vars)) value ? root.style.setProperty(name, value) : root.style.removeProperty(name);
  for (const [name, value] of Object.entries(attrs)) value ? (root.dataset[name] = value) : delete root.dataset[name];
  let style = document.getElementById("prism-user-css");
  if (!style) {
    style = document.createElement("style");
    style.id = "prism-user-css";
    document.head.append(style);
  }
  // Si filtra anche qui: un valore salvato a mano non deve saltare il controllo.
  style.textContent = safeCss(look.css) ?? "";
}

/** Una scorciatoia globale deve avere Ctrl o Alt (o essere un tasto F), o ruberebbe una lettera al gioco. */
export const usableShortcut = (key: string) => /^(Ctrl|Alt)\+/.test(key) || /(^|\+)F([1-9]|1\d|2[0-4])$/.test(key);
