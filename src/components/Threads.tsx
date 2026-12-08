import { ArrowLeft, MessagesSquare, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { canWrite } from "../services/community";
import { onScreen } from "../services/onScreen";
import { can } from "../services/roles";
import { useApp, useCurrent } from "../stores/app";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import { createThread, deleteThread, threadsOf } from "../stores/threads";
import { useUnread } from "../stores/unread";
import type { Channel } from "../types";
import { field, primary } from "./AuthScreen";
import { IconButton } from "./IconButton";
import { MAX } from "./MessageRow";

function ThreadList({ list, onOpen }: { list: Channel[]; onOpen: (id: string) => void }) {
  const unread = useUnread((s) => s.byChannel);
  const users = useData((s) => s.users);
  return (
    <ul className="space-y-1">
      {list.map((t) => (
        <li key={t.id}>
          <button onClick={() => onOpen(t.id)} className="glass flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:border-violet/60">
            <MessagesSquare size={15} className="shrink-0 text-zinc-500" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{t.name}</span>
              {t.createdBy && users[t.createdBy] && <span className="block text-[0.6875rem] text-zinc-500">di {users[t.createdBy]!.name}</span>}
            </span>
            {unread[t.id] && <span aria-label="Non letto" className="size-2 shrink-0 rounded-full bg-violet" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Pulsante nell'intestazione di un canale testuale. */
export function ThreadsButton({ channelId }: { channelId: string }) {
  const { server } = useCurrent();
  const [open, setOpen] = useState(false);
  const list = threadsOf(server.id, channelId);
  return (
    <span className="relative" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <IconButton label="Thread" pressed={open} onClick={() => setOpen((v) => !v)}><MessagesSquare size={16} /></IconButton>
      {open && (
        <>
          <div className="fixed inset-0" onClick={() => setOpen(false)} />
          <div ref={onScreen} className="absolute top-9 right-0 max-h-96 w-72 overflow-y-auto rounded-2xl border border-white/10 bg-slab/95 p-2 shadow-2xl">
            {list.length === 0 && <p className="p-3 text-sm text-zinc-500">Nessun thread. Aprine uno dal menu di un messaggio.</p>}
            <ThreadList list={list} onOpen={(id) => (setOpen(false), useApp.getState().openChannel(server.id, id))} />
          </div>
        </>
      )}
    </span>
  );
}

/** Intestazione di un thread: ritorno al canale e chiusura. */
export function ThreadActions({ thread }: { thread: Channel }) {
  const { server } = useCurrent();
  const myId = useData((s) => s.me.id);
  const [confirming, setConfirming] = useState(false);
  const mayDelete = thread.createdBy === myId || can(server, myId, "canManageChannels");
  return (
    <>
      <IconButton label="Torna al canale" onClick={() => useApp.getState().openChannel(server.id, thread.parentId!)}><ArrowLeft size={16} /></IconButton>
      {mayDelete &&
        (confirming ? (
          <button autoFocus onBlur={() => setConfirming(false)} className="px-2 text-xs font-semibold text-rose-400" onClick={() => deleteThread(server.id, thread.id, thread.parentId!).catch((e) => useMessages.setState({ error: String(e) }))}>
            Elimina davvero
          </button>
        ) : (
          <IconButton label="Elimina thread" onClick={() => setConfirming(true)}><Trash2 size={16} /></IconButton>
        ))}
    </>
  );
}

export function ForumPanel({ channel }: { channel: Channel }) {
  const { server } = useCurrent();
  const [writing, setWriting] = useState(false);
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  const list = threadsOf(server.id, channel.id);
  const writer = canWrite(server, channel, useData((s) => s.me.id));
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const title = String(data.get("title")).trim();
    const body = String(data.get("body")).trim();
    if (!title || !body) return;
    setState({ busy: true });
    createThread(server.id, channel.id, title, { body }).catch((err) => setState({ error: String(err) }));
  };
  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-black/30">
      <header className="glass flex h-13 shrink-0 items-center gap-2 border-x-0 border-t-0 px-4">
        <MessagesSquare size={18} className="text-zinc-500" />
        <h2 className="font-display text-sm font-semibold">{channel.name}</h2>
        {writer && (
          <button onClick={() => setWriting((v) => !v)} className="ml-auto rounded-lg bg-indigo px-3 py-1 text-sm hover:bg-violet">
            {writing ? "Annulla" : "Nuovo post"}
          </button>
        )}
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {writing && (
          <form onSubmit={submit} className="glass-raised space-y-2 rounded-2xl p-3">
            <input name="title" required autoFocus maxLength={50} placeholder="Titolo" aria-label="Titolo" className={field} />
            <textarea name="body" required rows={4} maxLength={MAX} placeholder="Di cosa vuoi parlare?" aria-label="Testo del post" className={`${field} resize-none`} />
            {state.error && <p role="alert" className="text-xs text-rose-400">{state.error}</p>}
            <button disabled={state.busy} className={primary}>Pubblica</button>
          </form>
        )}
        {list.length === 0 && !writing && <p className="text-sm text-zinc-500">Ancora nessun post. Apri tu la prima discussione.</p>}
        <ThreadList list={list} onOpen={(id) => useApp.getState().openChannel(server.id, id)} />
      </div>
    </main>
  );
}
