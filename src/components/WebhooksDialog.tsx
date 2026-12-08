import { Copy, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { must, supabase } from "../services/supabase";
import { channelsOf } from "../stores/app";
import type { Server } from "../types";
import { field, primary } from "./AuthScreen";
import { Modal } from "./Dialogs";
import { IconButton } from "./IconButton";

interface Hook {
  id: string;
  channel_id: string;
  name: string;
  token: string;
}

const address = (h: Hook) => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/webhook?id=${h.id}&token=${h.token}`;

export function WebhooksDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const channels = channelsOf(server).filter((c) => c.kind === "text");
  const [list, setList] = useState<Hook[]>([]);
  const [note, setNote] = useState("");
  const fail = (e: unknown) => setNote(String(e));
  const load = () =>
    must(supabase.from("webhooks").select().in("channel_id", channels.map((c) => c.id)).order("created_at")).then((rows) => setList(rows as Hook[]), fail);
  useEffect(() => void load(), [server.id]);

  const create = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    must(supabase.from("webhooks").insert({ channel_id: String(data.get("channel")), name: String(data.get("name")).trim() }))
      .then(() => (form.reset(), setNote(""), load()), fail);
  };

  return (
    <Modal title={`Webhook di ${server.name}`} onClose={onClose} className="w-96 space-y-3 p-5">
      <p className="text-xs text-zinc-400">
        Un indirizzo segreto con cui un programma (GitHub, un server di gioco, uno script) scrive in un canale. Funziona con chi supporta i webhook di Discord. Non condividerlo.
      </p>
      <ul className="max-h-48 space-y-1 overflow-y-auto">
        {list.map((h) => (
          <li key={h.id} className="flex items-center gap-2 rounded-lg border border-white/10 px-2 py-1 text-sm">
            <span className="min-w-0 flex-1 truncate">
              {h.name} <span className="text-zinc-500">#{channels.find((c) => c.id === h.channel_id)?.name}</span>
            </span>
            <IconButton label={`Copia l'indirizzo di ${h.name}`} onClick={() => navigator.clipboard.writeText(address(h)).then(() => setNote("Indirizzo copiato."), fail)}><Copy size={14} /></IconButton>
            <IconButton label={`Elimina ${h.name}`} onClick={() => void must(supabase.from("webhooks").delete().eq("id", h.id)).then(load, fail)}><Trash2 size={14} /></IconButton>
          </li>
        ))}
      </ul>
      <form onSubmit={create} className="space-y-2">
        <input name="name" required maxLength={32} placeholder="Nome del bot" aria-label="Nome del bot" className={field} />
        <select name="channel" aria-label="Canale" className={field}>
          {channels.map((c) => (
            <option key={c.id} value={c.id} className="bg-slab">#{c.name}</option>
          ))}
        </select>
        <button className={primary}>Crea webhook</button>
      </form>
      {note && <p role="status" className="text-xs text-zinc-300">{note}</p>}
    </Modal>
  );
}
