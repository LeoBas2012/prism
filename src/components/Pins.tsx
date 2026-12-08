import { Pin } from "lucide-react";
import { useEffect, useState } from "react";
import { useData } from "../stores/data";
import { loadPinned, useMessages } from "../stores/messages";
import type { Message } from "../types";
import { IconButton } from "./IconButton";
import { preview } from "./MessageRow";

const date = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" });

export function Pins({ channelId }: { channelId: string }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Message[] | null>(null);
  const users = useData((s) => s.users);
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
      {open && (
        <>
          {/* Un clic fuori chiude. */}
          <div className="fixed inset-0" onClick={() => setOpen(false)} />
          <div className="absolute top-9 right-0 max-h-96 w-80 overflow-y-auto rounded-2xl border border-white/10 bg-slab/95 p-2 shadow-2xl">
            {list?.length === 0 && <p className="p-3 text-sm text-zinc-500">Nessun messaggio fissato.</p>}
            {list?.map((m) => (
              <button
                key={m.id}
                className="block w-full rounded-lg px-3 py-2 text-left hover:bg-white/5"
                onClick={() => {
                  document.getElementById(`msg-${m.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
                  setOpen(false);
                }}
              >
                <span className="text-xs font-semibold" style={{ color: users[m.authorId]?.color }}>{users[m.authorId]?.name ?? "Utente"}</span>
                <span className="ml-2 text-[11px] text-zinc-500">{date.format(m.createdAt)}</span>
                <span className="line-clamp-3 text-sm break-words">{preview(m.content)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </span>
  );
}
