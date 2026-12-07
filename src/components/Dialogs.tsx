import { motion } from "framer-motion";
import { type FormEvent, type ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "../stores/app";
import { createChannel, createServer, deleteServer, joinServer, regenerateInvite, removeMember, HOME, useData } from "../stores/data";
import type { Server } from "../types";
import { field, primary } from "./AuthScreen";
import { DangerButton } from "./DangerButton";

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-40 grid place-items-center bg-black/50 backdrop-blur-md"
      onMouseDown={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()} className="glass-raised w-80 space-y-3 rounded-2xl p-5">
        <h2 className="font-display font-semibold">{title}</h2>
        {children}
      </div>
    </motion.div>,
    document.body,
  );
}

/** Un campo e un pulsante; chi chiama chiude il dialogo solo se l'azione riesce. */
function Form(props: { label: string; action: string; autoFocus?: boolean; children?: ReactNode; onSubmit: (value: string) => Promise<void> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("value")).trim();
    if (!value) return;
    setBusy(true);
    try {
      await props.onSubmit(value);
    } catch (err) {
      setError(String(err));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <input name="value" required maxLength={50} autoFocus={props.autoFocus} placeholder={props.label} aria-label={props.label} className={field} />
      {props.children}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <button disabled={busy} className={primary}>{props.action}</button>
    </form>
  );
}

export function AddServerDialog({ onClose }: { onClose: () => void }) {
  const enter = (id: string) => {
    useApp.getState().selectServer(id);
    onClose();
  };
  return (
    <Modal title="Aggiungi un server" onClose={onClose}>
      <Form label="Nome del nuovo server" action="Crea server" autoFocus onSubmit={async (v) => enter(await createServer(v))} />
      <hr className="border-white/10" />
      <Form label="Codice invito" action="Entra con il codice" onSubmit={async (v) => enter(await joinServer(v))} />
    </Modal>
  );
}

export function AddChannelDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const [kind, setKind] = useState<"text" | "voice">("text");
  return (
    <Modal title="Nuovo canale" onClose={onClose}>
      <Form
        label="Nome del canale"
        action="Crea canale"
        autoFocus
        onSubmit={async (name) => {
          const id = await createChannel(server.id, name, kind);
          useApp.getState().openChannel(server.id, id);
          onClose();
        }}
      >
        <div className="flex gap-4 text-sm">
          {(["text", "voice"] as const).map((k) => (
            <label key={k} className="flex items-center gap-1.5">
              <input type="radio" checked={kind === k} onChange={() => setKind(k)} className="accent-violet" />
              {k === "text" ? "Testuale" : "Vocale"}
            </label>
          ))}
        </div>
      </Form>
    </Modal>
  );
}

export function InviteDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const owner = useData((s) => s.me.id === server.ownerId);
  return (
    <Modal title={`Invita in ${server.name}`} onClose={onClose}>
      <p className="text-sm text-zinc-400">Manda questo codice agli amici: lo inseriscono premendo + nella barra dei server. Chi si registra da solo ha un server suo.</p>
      <code className="block rounded-lg bg-black/40 py-2 text-center text-lg tracking-widest select-text">{server.inviteCode}</code>
      <button autoFocus className={primary} onClick={() => void navigator.clipboard.writeText(server.inviteCode).then(() => setCopied(true))}>
        {copied ? "Copiato" : "Copia codice"}
      </button>
      {owner && (
        <DangerButton
          label="Rigenera codice"
          confirm="Il vecchio codice smetterà di funzionare: confermi?"
          action={async () => {
            await regenerateInvite(server.id);
            setCopied(false);
          }}
        />
      )}
    </Modal>
  );
}

export function ServerDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const myId = useData((s) => s.me.id);
  const owner = server.ownerId === myId;
  const done = () => {
    useApp.getState().selectServer(HOME);
    onClose();
  };
  return (
    <Modal title={server.name} onClose={onClose}>
      <p className="text-sm text-zinc-400">
        {owner ? "Eliminando il server cancelli per tutti canali e messaggi. Non si può annullare." : "Per rientrare ti servirà un codice invito."}
      </p>
      <DangerButton
        label={owner ? "Elimina server" : "Esci dal server"}
        confirm={owner ? "Sì, elimina definitivamente" : "Sì, esci"}
        action={async () => {
          await (owner ? deleteServer(server.id) : removeMember(server.id, myId));
          done();
        }}
      />
    </Modal>
  );
}
