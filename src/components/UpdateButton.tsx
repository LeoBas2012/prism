import { isTauri } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { primary } from "./AuthScreen";
import { Modal } from "./Dialogs";

/** Se su GitHub Releases c'è una versione più nuova: una finestra all'avvio e il pulsante nella barra. Il controllo non blocca l'avvio. */
export function UpdateButton() {
  const [update, setUpdate] = useState<Update | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    // Offline o nessuna release pubblicata: si riprova al prossimo avvio.
    if (isTauri() && !import.meta.env.DEV)
      check({ timeout: 10_000 }).then((found) => {
        setUpdate(found);
        setAsking(!!found);
      }, () => {});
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
  const label = state === "busy" ? "Aggiorno…" : state === "failed" ? "Riprova aggiornamento" : `Aggiorna a ${update.version}`;
  return (
    <>
      <button disabled={state === "busy"} onClick={() => void install()} className="mr-2 flex h-6 items-center gap-1.5 self-center rounded-lg glass-button-accent px-2.5 text-xs">
        <Download size={12} /> {label}
      </button>
      {asking && (
        <Modal title="C'è una nuova versione di Prism" onClose={() => setAsking(false)} className="w-96 space-y-3 p-5">
          <p className="text-sm">
            Prism <b>{update.version}</b> è pronto: tu hai la {update.currentVersion}. Aggiorna per avere le novità e le correzioni.
          </p>
          {update.body && <p className="max-h-32 overflow-y-auto whitespace-pre-line text-xs text-zinc-400">{update.body}</p>}
          {state === "failed" && <p role="alert" className="text-xs text-rose-400">Aggiornamento non riuscito: riprova, o scarica Prism da GitHub.</p>}
          <button disabled={state === "busy"} onClick={() => void install()} className={primary}>{label.replace("Aggiorna a", "Aggiorna ora a")}</button>
          <button onClick={() => setAsking(false)} className="w-full rounded-xl glass-button py-2 text-sm">Più tardi</button>
        </Modal>
      )}
    </>
  );
}
