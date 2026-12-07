import { isTauri } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";

/** Compare solo se su GitHub Releases c'è una versione più nuova. Il controllo non blocca l'avvio. */
export function UpdateButton() {
  const [update, setUpdate] = useState<Update | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  useEffect(() => {
    // Offline o nessuna release pubblicata: si riprova al prossimo avvio.
    if (isTauri() && !import.meta.env.DEV) check({ timeout: 10_000 }).then(setUpdate, () => {});
  }, []);

  if (!update) return null;
  const install = async () => {
    setState("busy");
    try {
      await update.downloadAndInstall();
      await relaunch();
    } catch {
      setState("failed");
    }
  };
  return (
    <button
      disabled={state === "busy"}
      onClick={() => void install()}
      className="mr-2 flex h-6 items-center gap-1.5 self-center rounded-md bg-violet/25 px-2 text-xs hover:bg-violet/40"
    >
      <Download size={12} />
      {state === "busy" ? "Aggiorno…" : state === "failed" ? "Riprova aggiornamento" : `Aggiorna a ${update.version}`}
    </button>
  );
}
