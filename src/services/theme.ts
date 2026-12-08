export const ACCENTS = {
  violet: { label: "Viola Prism", color: "#8b5cf6", strong: "#6366f1" },
  cyan: { label: "Ciano Ghiaccio", color: "#22d3ee", strong: "#0e7490" },
  emerald: { label: "Verde Smeraldo", color: "#34d399", strong: "#047857" },
  pink: { label: "Rosa Neon", color: "#f472b6", strong: "#db2777" },
};
export type Accent = keyof typeof ACCENTS;

/** `glass`: 0 = pannelli pieni, 50 = come sempre, 100 = il più trasparente e sfocato. */
export function applyTheme(accent: Accent, glass: number) {
  const { color, strong } = ACCENTS[accent] ?? ACCENTS.violet;
  const style = document.documentElement.style;
  style.setProperty("--color-violet", color);
  style.setProperty("--color-indigo", strong);
  style.setProperty("--glass", String(glass / 50));
}
