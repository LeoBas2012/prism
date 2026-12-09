import { type FormEvent, useState } from "react";
import { useApp } from "../stores/app";
import { importDiscord } from "../stores/data";
import { field, primary } from "./AuthScreen";
import { Modal } from "./Dialogs";

/** Canali, vocali e immagine di un tuo server Discord. Si usa un bot tuo: Discord vieta di usare l'account personale. */
export function ImportDiscordDialog({ onClose, server }: { onClose: () => void; server?: string }) {
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: string }>({});
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setState({ busy: true });
    try {
      const { id, channels, icon } = await importDiscord(String(data.get("guild")).trim(), String(data.get("token")).trim(), server);
      useApp.getState().selectServer(id);
      setState({ done: `Importati ${channels} canali${icon ? " e l'immagine" : ""}. Ora puoi azzerare il token del bot.` });
    } catch (err) {
      setState({ error: String(err instanceof Error ? err.message : err) });
    }
  };
  if (state.done)
    return (
      <Modal title="Server importato" onClose={onClose}>
        <p role="status" className="text-sm">{state.done}</p>
        <button className={primary} onClick={onClose}>Fatto</button>
      </Modal>
    );
  return (
    <Modal title={server ? "Aggiungi canali da Discord" : "Importa da Discord"} onClose={onClose} className="w-[26rem] space-y-3 p-5">
      <ol className="list-decimal space-y-1 pl-5 text-xs text-zinc-400">
        <li>Su discord.com/developers/applications crea un&apos;applicazione, poi in <b>Bot</b> premi <b>Reset Token</b> e copialo.</li>
        <li>In <b>OAuth2</b> scegli <b>bot</b> e apri il link per invitarlo nel tuo server (nessun permesso serve).</li>
        <li>In Discord attiva <b>Modalità sviluppatore</b>, poi clic destro sul server → <b>Copia ID</b>.</li>
      </ol>
      <p className="text-xs text-zinc-400">{server ? "I canali si aggiungono a quelli che hai già (l'immagine solo se il server non ne ha una). " : ""}Si importano i canali e l&apos;immagine, non i messaggi né i membri. Il token serve una volta e non viene salvato: dopo, azzeralo.</p>
      <form onSubmit={submit} className="space-y-2">
        <input name="guild" required inputMode="numeric" autoFocus placeholder="ID del server" aria-label="ID del server" className={field} />
        <input name="token" required type="password" autoComplete="off" placeholder="Token del bot" aria-label="Token del bot" className={field} />
        {state.error && <p role="alert" className="text-xs text-rose-400">{state.error}</p>}
        <button disabled={state.busy} className={primary}>{state.busy ? "Importo…" : "Importa"}</button>
      </form>
    </Modal>
  );
}
