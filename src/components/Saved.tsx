import { Bookmark as BookmarkIcon, X } from "lucide-react";
import { useEffect, useState } from "react";
import { onScreen } from "../services/onScreen";
import { must, supabase } from "../services/supabase";
import { channelsOf, useApp } from "../stores/app";
import { type Bookmark, listBookmarks, removeBookmark } from "../stores/chatTools";
import { HOME, useData } from "../stores/data";
import { jumpTo, useMessages } from "../stores/messages";
import { IconButton } from "./IconButton";
import { preview } from "./MessageRow";

const date = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" });

/** I messaggi che ho salvato, di qualunque conversazione. */
export function Saved() {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Bookmark[] | null>(null);
  const users = useData((s) => s.users);
  const fail = (e: unknown) => useMessages.setState({ error: e instanceof Error ? e.message : String(e) });

  useEffect(() => {
    if (open) listBookmarks().then(setList, fail);
  }, [open]);

  const go = async (b: Bookmark) => {
    setOpen(false);
    const dm = b.conversation.startsWith("dm-");
    const { servers } = useData.getState();
    const server = dm ? undefined : servers.find((s) => channelsOf(s).some((c) => c.id === b.conversation));
    if (!dm && !server) return fail(new Error("Non puoi più aprire questo canale: resta il testo salvato."));
    const row = (await must(supabase.from(dm ? "direct_messages" : "messages").select("created_at").eq("id", b.messageId).limit(1))) as { created_at: string }[];
    if (!row[0]) return fail(new Error("Il messaggio non esiste più: resta il testo salvato."));
    useApp.getState().openChannel(dm ? HOME : server!.id, b.conversation);
    void jumpTo({ id: b.messageId, channelId: b.conversation, createdAt: Date.parse(row[0].created_at) } as Parameters<typeof jumpTo>[0]);
  };

  return (
    <span className="relative" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <IconButton label="Messaggi salvati" onClick={() => setOpen((v) => !v)}><BookmarkIcon size={16} /></IconButton>
      {open && (
        <>
          <div className="fixed inset-0" onClick={() => setOpen(false)} />
          <div ref={onScreen} className="absolute top-9 right-0 max-h-96 w-80 overflow-y-auto rounded-2xl border border-white/10 bg-slab/95 p-2 shadow-2xl">
            {list?.length === 0 && <p className="p-3 text-sm text-zinc-500">Niente di salvato. Dal menu "Altro" di un messaggio scegli "Salva nei segnalibri".</p>}
            {list?.map((b) => (
              <div key={b.messageId} className="group/saved flex items-start gap-1 rounded-lg px-3 py-2 hover:bg-white/5">
                <button className="min-w-0 flex-1 text-left" onClick={() => void go(b)}>
                  <span className="text-xs font-semibold" style={{ color: users[b.authorId]?.color }}>{users[b.authorId]?.name ?? "Utente"}</span>
                  <span className="ml-2 text-[0.6875rem] text-zinc-500">{date.format(Date.parse(b.createdAt))}</span>
                  <span className="line-clamp-3 text-sm break-words">{preview(b.content)}</span>
                </button>
                <IconButton label="Togli dai salvati" onClick={() => removeBookmark(b.messageId).then(() => setList((l) => l?.filter((x) => x.messageId !== b.messageId) ?? null), fail)}><X size={13} /></IconButton>
              </div>
            ))}
          </div>
        </>
      )}
    </span>
  );
}
