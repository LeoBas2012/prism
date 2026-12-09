import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { type Event, type Kind, kindOf, TITLES } from "../services/activity";
import { supabase } from "../services/supabase";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import { useWatch } from "../stores/watch";
import type { Message } from "../types";
import { FeatureTile } from "./FeatureIcon";

// Lavagna, partite e anteprime stanno in un pezzo a parte: si scarica solo quando in chat c'è una funzionalità.
const Preview = lazy(() => import("./ActivityBody").then((m) => ({ default: m.ActivityPreview })));
const Window = lazy(() => import("./ActivityBody").then((m) => ({ default: m.ActivityWindow })));

export const NAMES: Record<Kind, string> = { board: "Lavagna", tris: "Tris", chess: "Scacchi", watch: "YouTube insieme" };

/** Il messaggio con l'attività e, accanto, la sua riga nel database. */
export async function sendActivity(channelId: string, kind: Kind) {
  const id = crypto.randomUUID();
  if (!(await useMessages.getState().send(channelId, TITLES[kind], undefined, id))) return;
  const target = channelId.startsWith("dm-") ? { dm_id: id } : { message_id: id };
  const { error } = await supabase.from("activities").insert({ kind, ...target });
  if (error) useMessages.setState({ error: `Attività non creata: ${error.message}` });
}

export interface Row {
  id: string;
  kind: Kind;
  creator_id: string;
  everyone: boolean;
  editors: string[];
}

type EventRow = { id: number; user_id: string; data: Event["data"]; created_at: string };

// shortcut: scarto tra l'orologio del PC e quello del server stimato dall'ultimo evento proprio.
let skew = 0;
export const serverNow = () => Date.now() + skew;

/** Riga ed eventi, aggiornati dal vivo. */
export function useActivity(message: Message) {
  const [row, setRow] = useState<Row | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [error, setError] = useState("");
  const column = message.channelId.startsWith("dm-") ? "dm_id" : "message_id";
  const merge = (list: EventRow[]) =>
    setEvents((old) => {
      const all = new Map(old.map((e) => [e.id, e]));
      for (const r of list) all.set(r.id, { id: r.id, user: r.user_id, data: r.data, at: Date.parse(r.created_at) });
      return [...all.values()].sort((a, b) => a.id - b.id);
    });

  useEffect(() => {
    let live = true;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    void supabase.from("activities").select("*").eq(column, message.id).maybeSingle().then(({ data }) => {
      if (!live) return;
      if (!data) return setError("Attività non disponibile.");
      setRow(data as Row);
      channel = supabase
        .channel(`activity-${data.id}-${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity_events", filter: `activity_id=eq.${data.id}` }, (p) => merge([p.new as EventRow]))
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "activities", filter: `id=eq.${data.id}` }, (p) => setRow(p.new as Row))
        // Si legge dopo l'iscrizione, così nel mezzo non si perde niente.
        .subscribe(async (status) => {
          if (status !== "SUBSCRIBED") return;
          // A pagine: il server restituisce al massimo 1000 righe per volta.
          for (let from = 0; ; from += 1000) {
            const page = await supabase.from("activity_events").select("id, user_id, data, created_at").eq("activity_id", data.id).order("id").range(from, from + 999);
            if (page.error) return setError("Non riesco a caricare l'attività.");
            merge(page.data as EventRow[]);
            if (page.data.length < 1000) return;
          }
        });
    });
    return () => {
      live = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [message.id, column]);

  const act = async (data: Event["data"]) => {
    if (!row) return;
    const sent = Date.now();
    const res = await supabase.from("activity_events").insert({ activity_id: row.id, data }).select("id, user_id, data, created_at");
    if (res.error) return setError(`Non inviato: ${res.error.message}`);
    setError("");
    skew = Date.parse(res.data[0]!.created_at) - (sent + Date.now()) / 2;
    merge(res.data as EventRow[]);
  };
  const share = async (patch: Partial<Pick<Row, "everyone" | "editors">>) => {
    const res = await supabase.from("activities").update(patch).eq("id", row!.id).select().single();
    if (res.error) return setError("Permessi non salvati.");
    setRow(res.data as Row);
  };
  return { row, events, error, act, share };
}

export type Live = ReturnType<typeof useActivity> & { row: Row };

/** Vero la prima volta che l'elemento entra nello schermo: le anteprime non partono finché non si vedono. */
function useSeen() {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const watcher = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), { rootMargin: "200px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

export function ActivityCard({ message }: { message: Message }) {
  const kind = kindOf(message.content)!;
  const [open, setOpen] = useState(false);
  const [ref, seen] = useSeen();
  const author = useData((s) => s.users[message.authorId]?.name);
  return (
    <div ref={ref} className="glass-raised my-1 w-full max-w-sm rounded-xl p-3">
      <div className="flex items-center gap-3">
        <FeatureTile kind={kind} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{NAMES[kind]}</span>
          <span className="block truncate text-xs text-zinc-500">di {author ?? "Utente"}</span>
        </span>
        <button onClick={() => (kind === "watch" ? useWatch.setState({ message }) : setOpen(true))} className="rounded-xl glass-button-accent px-3 py-1 text-sm">Apri</button>
      </div>
      <Suspense fallback={null}>
        {seen && <Preview message={message} kind={kind} />}
        {open && <Window message={message} kind={kind} onClose={() => setOpen(false)} />}
      </Suspense>
    </div>
  );
}
