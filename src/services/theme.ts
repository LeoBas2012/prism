export const ACCENTS = {
  violet: { label: "Viola Prism", color: "#8b5cf6", strong: "#6366f1" },
  cyan: { label: "Ciano Ghiaccio", color: "#22d3ee", strong: "#0e7490" },
  emerald: { label: "Verde Smeraldo", color: "#34d399", strong: "#047857" },
  pink: { label: "Rosa Neon", color: "#f472b6", strong: "#db2777" },
};
export type Accent = keyof typeof ACCENTS;

/** `glass`: 0 = pannelli pieni, 50 = come sempre, 100 = il più trasparente e sfocato. */
export function applyTheme(accent: Accent, glass: number, custom = "") {
  // Con un colore proprio la variante dei pulsanti è più scura: il testo bianco si legge.
  const { color, strong } = /^#[0-9a-f]{6}$/i.test(custom)
    ? { color: custom, strong: `color-mix(in srgb, ${custom} 65%, black)` }
    : (ACCENTS[accent] ?? ACCENTS.violet);
  const style = document.documentElement.style;
  style.setProperty("--color-violet", color);
  style.setProperty("--color-indigo", strong);
  style.setProperty("--glass", String(glass / 50));
}

const gradient = (a: string, b: string, c: string) => `linear-gradient(135deg, ${a}, ${b} 55%, ${c})`;

/** Sfondi dell'intera finestra: scuri, perché il testo resti leggibile. */
const dim = (color: string) => `color-mix(in srgb, ${color} 55%, #09090b)`;

/** Un tema è lo sfondo con il suo vetro e la sua tinta dei pannelli. */
export const THEMES: Partial<Record<string, { glass: number; tint: string }>> = {
  prism: { glass: 45, tint: "#262626" },
  none: { glass: 50, tint: "" },
};

export const BACKGROUNDS = {
  prism: { label: "Prism", css: `linear-gradient(135deg, ${dim("#7b24ff")}, ${dim("#00080a")})` },
  none: { label: "Dark", css: "" },
  aurora: { label: "Aurora", css: gradient("#312e81", "#0f172a", "#065f46") },
  sunset: { label: "Tramonto", css: gradient("#7c2d12", "#4a044e", "#1e1b4b") },
  ocean: { label: "Oceano", css: gradient("#0c4a6e", "#172554", "#042f2e") },
  forest: { label: "Foresta", css: gradient("#14532d", "#052e16", "#1c1917") },
  candy: { label: "Neon", css: gradient("#831843", "#2e1065", "#083344") },
};
export type Background = keyof typeof BACKGROUNDS;

export function applyBackground(background: Background | "image" | "custom", image: string, from: string, to: string) {
  // Sull'immagine un velo scuro: anche una foto chiara deve lasciar leggere.
  const css =
    background === "image"
      ? image && `linear-gradient(rgb(9 9 11 / 0.68) 0 0), url("${image}") center / cover`
      : background === "custom"
        ? `linear-gradient(135deg, ${dim(from)}, ${dim(to)})`
        : BACKGROUNDS[background]?.css;
  document.documentElement.style.setProperty("--wallpaper", css || "none");
}

/** Ridotta a 1920px e in JPEG: sta nelle impostazioni locali senza pesare. */
export async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  bitmap.close();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
