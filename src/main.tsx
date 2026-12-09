import "@fontsource-variable/figtree";
import "@fontsource-variable/sora";
import { isTauri } from "@tauri-apps/api/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./styles/index.css";

const overlay = isTauri() && getCurrentWindow().label === "voice-overlay";
if (isTauri()) document.documentElement.dataset[overlay ? "overlay" : "native"] = "";

// Il service worker serve solo alla versione web installata sul telefono.
if (import.meta.env.PROD && !isTauri()) void navigator.serviceWorker?.register("./sw.js").catch(() => {});

const root = createRoot(document.getElementById("root")!);

// Import separati: l'overlay non deve avviare un secondo Supabase con la stessa sessione.
async function start() {
  if (overlay) {
    const { Overlay } = await import("./components/Overlay");
    return root.render(<Overlay />);
  }
  const [{ App }, { useApp, loadWallpaper, loadCustomSounds }, { applyTheme, applyBackground }, { applyLook }, , , { resolveLang }, { applyLanguage }] = await Promise.all([import("./App"), import("./stores/app"), import("./services/theme"), import("./services/look"), import("./services/ingame"), import("./services/gameWatch"), import("./services/i18n"), import("./services/i18nDom")]);
  useApp.subscribe((s, prev) => {
    applyTheme(s.accent, s.glass, s.look.customAccent);
    if (s.look !== prev.look) applyLook(s.look);
    if (s.look.lang !== prev.look.lang) void applyLanguage(resolveLang(s.look.lang));
    const { gradientFrom: from, gradientTo: to } = s.look;
    if (s.background !== prev.background || s.wallpaper !== prev.wallpaper || from !== prev.look.gradientFrom || to !== prev.look.gradientTo)
      applyBackground(s.background, s.wallpaper, from, to);
  });
  // Prima le impostazioni locali, poi la UI.
  await useApp.persist.rehydrate();
  // Senza immagine l'app si apre lo stesso.
  await loadWallpaper().catch(() => {});
  await loadCustomSounds().catch(() => {});
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  // Dopo il disegno: da qui in poi l'osservatore traduce anche ciò che compare dopo.
  void applyLanguage(resolveLang(useApp.getState().look.lang));
}

start().catch((e) => root.render(<p role="alert">Prism non riesce ad avviarsi: {String(e)}</p>));

// Un file rilasciato fuori posto non deve aprirsi al posto dell'app.
for (const type of ["dragover", "drop"] as const)
  window.addEventListener(type, (e) => e.dataTransfer?.types.includes("Files") && e.preventDefault());
