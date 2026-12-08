import { invoke, isTauri } from "@tauri-apps/api/core";
import { useApp } from "../stores/app";
import { setMyGame } from "../stores/data";
import { gameFrom } from "./games";

async function look() {
  if (!useApp.getState().shareGame) return setMyGame(null);
  const csv = await invoke<string>("processes").catch(() => "");
  // Nel frattempo può essere stato spento.
  setMyGame(useApp.getState().shareGame ? gameFrom(csv) : null);
}

if (isTauri()) {
  setInterval(() => void look(), 30_000);
  useApp.subscribe((s, prev) => s.shareGame !== prev.shareGame && void look());
}
