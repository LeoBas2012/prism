import "@fontsource-variable/figtree";
import "@fontsource-variable/sora";
import { isTauri } from "@tauri-apps/api/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { seedMessages } from "./mocks/data";
import { api } from "./services/api";
import { useApp } from "./stores/app";
import "./styles/index.css";

if (isTauri()) document.documentElement.dataset.native = "";

const root = createRoot(document.getElementById("root")!);

// Prima il database (impostazioni e messaggi demo), poi la UI.
async function start() {
  await api.seedMessages(seedMessages());
  await useApp.persist.rehydrate();
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

start().catch((e) => root.render(<p role="alert">Prism non riesce ad avviarsi: {String(e)}</p>));
