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
      const [invite = "", guild = "", token = ""] = ["invite", "guild", "token"].map((k) => String(data.get(k)).trim());
      if (!token && !invite) throw new Error("Incolla il link d'invito, oppure ID e token del bot.");
      if (token && !guild) throw new Error("Con il token serve anche l'ID del server.");
      const { id, channels, icon } = await importDiscord({ invite, guild, token }, server);
      useApp.getState().selectServer(id);
      setState({
        done: `Importati ${channels} canali${icon ? " e l'immagine" : ""}. ${token ? "Ora puoi azzerare il token del bot." : "Senza bot non si vedono tutti i canali di testo: per averli riprova con ID e token."}`,
      });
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
      <p className="text-xs text-zinc-400">
        {server ? "I canali si aggiungono a quelli che hai già (l'immagine solo se il server non ne ha una). " : ""}
        Basta il link d&apos;invito del server (quello che dai agli amici): si prendono nome, immagine, il canale dell&apos;invito e i vocali (se il server ha attivato il widget). Per tutti i canali serve un bot tuo, qui sotto. Messaggi e membri non si importano.
      </p>
      <form onSubmit={submit} className="space-y-2">
        <input name="invite" autoFocus placeholder="Link d'invito (discord.gg/…)" aria-label="Link d'invito" className={field} />
        <details className="rounded-lg border border-white/10 p-2 text-xs text-zinc-400">
          <summary className="cursor-pointer select-none">Facoltativo: importa anche tutti i canali, con un bot tuo</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Su discord.com/developers/applications crea un&apos;applicazione, poi in <b>Bot</b> premi <b>Reset Token</b> e copialo.</li>
            <li>In <b>OAuth2</b> scegli <b>bot</b> e apri il link per invitarlo nel server (nessun permesso serve).</li>
            <li>In Discord attiva <b>Modalità sviluppatore</b>, poi clic destro sul server → <b>Copia ID</b>.</li>
          </ol>
          <p className="my-2">Il token serve una volta e non viene salvato: dopo, azzeralo.</p>
          <div className="space-y-2">
            <input name="guild" inputMode="numeric" placeholder="ID del server" aria-label="ID del server" className={field} />
            <input name="token" type="password" autoComplete="off" placeholder="Token del bot" aria-label="Token del bot" className={field} />
          </div>
        </details>
        {state.error && <p role="alert" className="text-xs text-rose-400">{state.error}</p>}
        <button disabled={state.busy} className={primary}>{state.busy ? "Importo…" : "Importa"}</button>
      </form>
    </Modal>
  );
}
