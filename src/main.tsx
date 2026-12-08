import "@fontsource-variable/figtree";
import "@fontsource-variable/sora";
import { isTauri } from "@tauri-apps/api/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./styles/index.css";

const overlay = isTauri() && getCurrentWindow().label === "voice-overlay";
if (isTauri()) document.documentElement.dataset[overlay ? "overlay" : "native"] = "";

const root = createRoot(document.getElementById("root")!);

// Import separati: l'overlay non deve avviare un secondo Supabase con la stessa sessione.
async function start() {
  if (overlay) {
    const { Overlay } = await import("./components/Overlay");
    return root.render(<Overlay />);
  }
  const [{ App }, { useApp, loadWallpaper }, { applyTheme, applyBackground }] = await Promise.all([import("./App"), import("./stores/app"), import("./services/theme"), import("./services/ingame")]);
  useApp.subscribe((s, prev) => {
    applyTheme(s.accent, s.glass);
    if (s.background !== prev.background || s.wallpaper !== prev.wallpaper) applyBackground(s.background, s.wallpaper);
  });
  // Prima le impostazioni locali, poi la UI.
  await useApp.persist.rehydrate();
  // Senza immagine l'app si apre lo stesso.
  await loadWallpaper().catch(() => {});
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

start().catch((e) => root.render(<p role="alert">Prism non riesce ad avviarsi: {String(e)}</p>));

// Un file rilasciato fuori posto non deve aprirsi al posto dell'app.
for (const type of ["dragover", "drop"] as const)
  window.addEventListener(type, (e) => e.dataTransfer?.types.includes("Files") && e.preventDefault());
