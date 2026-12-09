import { Pin } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { onScreen } from "../services/onScreen";
import { asMember } from "../services/roles";
import { useApp, useCurrent } from "../stores/app";
import { HOME, useData } from "../stores/data";
import { jumpTo, loadPinned, useMessages } from "../stores/messages";
import type { Message } from "../types";
import { IconButton } from "./IconButton";
import { preview } from "./MessageRow";

const date = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" });

/** Elenco a tendina di messaggi, per fissati e ricerca: un clic porta al messaggio. */
export function Results(props: { list: Message[] | null; empty: string; header?: ReactNode; onClose: () => void }) {
  const users = useData((s) => s.users);
  const { server } = useCurrent();
  const author = (id: string) => (users[id] ? asMember(server, users[id]) : undefined);
  return (
    <>
      {/* Un clic fuori chiude. */}
      <div className="fixed inset-0" onClick={props.onClose} />
      <div ref={onScreen} className="absolute top-9 right-0 max-h-96 w-80 overflow-y-auto rounded-2xl border border-white/10 bg-slab/95 p-2 shadow-2xl">
        {props.header}
        {props.list?.length === 0 && <p className="p-3 text-sm text-zinc-500">{props.empty}</p>}
        {props.list?.map((m) => (
          <button
            key={m.id}
            className="block w-full rounded-lg px-3 py-2 text-left hover:bg-white/5"
            onClick={() => {
              props.onClose();
              // Un risultato di un altro canale (filtro in:) apre prima quel canale.
              useApp.getState().openChannel(m.channelId.startsWith("dm-") ? HOME : server.id, m.channelId);
              void jumpTo(m);
            }}
          >
            <span className="text-xs font-semibold" style={{ color: author(m.authorId)?.color }}>{author(m.authorId)?.name ?? "Utente"}</span>
            <span className="ml-2 text-[0.6875rem] text-zinc-500">{date.format(m.createdAt)}</span>
            <span className="line-clamp-3 text-sm break-words">{preview(m.content)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function Pins({ channelId }: { channelId: string }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Message[] | null>(null);
  // Cambia a ogni nuova lettura del canale: l'elenco aperto resta aggiornato.
  const messages = useMessages((s) => s.byChannel[channelId]);

  useEffect(() => {
    if (!open) return;
    let current = true;
    loadPinned(channelId).then(
      (next) => current && setList(next),
      (e) => useMessages.setState({ error: String(e) }),
    );
    return () => {
      current = false;
    };
  }, [open, channelId, messages]);

  return (
    <span className="relative">
      <IconButton label="Messaggi fissati" onClick={() => setOpen((v) => !v)}><Pin size={16} /></IconButton>
      {open && <Results list={list} empty="Nessun messaggio fissato." onClose={() => setOpen(false)} />}
    </span>
  );
}
