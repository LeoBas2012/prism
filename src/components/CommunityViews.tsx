import { useCallback, useEffect, useState } from "react";
import { can } from "../services/roles";
import { levelOf, levelProgress } from "../services/levels";
import { useApp } from "../stores/app";
import { answerWelcome, createEvent, deleteEvent, joinPublic, listEvents, listPublic, listWelcome, listXp, setGoing, type PublicServer, type ServerEvent, type WelcomeQuestion } from "../stores/community";
import { useData } from "../stores/data";
import type { Server } from "../types";
import { field, primary } from "./AuthScreen";
import { Modal } from "./Dialogs";

const small = "rounded-xl glass-button px-3 py-1.5 text-xs font-medium disabled:opacity-50";
const day = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long" });
const hour = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" });
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Elenco dei server pubblici: si entra con un clic. */
export function DiscoverDialog({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<PublicServer[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const t = setTimeout(() => listPublic(q).then(setList, (e) => setError(msg(e))), 250);
    return () => clearTimeout(t);
  }, [q]);
  const enter = async (s: PublicServer) => {
    setError("");
    try {
      if (!s.joined) await joinPublic(s.id);
      useApp.getState().selectServer(s.id);
      onClose();
    } catch (e) {
      setError(msg(e));
    }
  };
  return (
    <Modal title="Server pubblici" onClose={onClose} className="w-96 space-y-3 p-5">
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca un server" aria-label="Cerca un server" className={field} />
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <div className="max-h-80 space-y-2 overflow-y-auto">
        {list?.length === 0 && <p className="text-sm text-zinc-400">Nessun server trovato.</p>}
        {list?.map((s) => (
          <div key={s.id} className="flex items-center gap-3 rounded-xl border border-white/10 p-2">
            {s.icon_url ? <img src={s.icon_url} alt="" className="size-10 rounded-xl object-cover" /> : <span className="grid size-10 place-items-center rounded-xl bg-white/10 font-semibold">{s.name[0]}</span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{s.name}</span>
              <span className="block truncate text-xs text-zinc-400">{s.description}</span>
              <span className="text-[0.6875rem] text-zinc-500">{s.members} membri</span>
            </span>
            <button className={small} onClick={() => void enter(s)}>{s.joined ? "Apri" : "Entra"}</button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

/** Eventi in programma, raggruppati per giorno; chi gestisce i canali li crea. */
export function EventsDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const myId = useData((s) => s.me.id);
  const users = useData((s) => s.users);
  const [events, setEvents] = useState<ServerEvent[]>([]);
  const [error, setError] = useState("");
  const manage = can(server, myId, "canManageChannels") || server.ownerId === myId;
  const voice = server.categories.flatMap((c) => c.channels).filter((c) => c.kind === "voice" || c.kind === "text");
  const load = useCallback(() => listEvents(server.id).then(setEvents, (e) => setError(msg(e))), [server.id]);
  useEffect(() => void load(), [load]);
  const run = (op: Promise<unknown>) => op.then(load, (e) => setError(msg(e)));
  const days = new Map<string, ServerEvent[]>();
  for (const e of events) days.set(day.format(new Date(e.starts_at)), [...(days.get(day.format(new Date(e.starts_at))) ?? []), e]);
  return (
    <Modal title={`Eventi di ${server.name}`} onClose={onClose} className="w-96 space-y-3 p-5">
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <div className="max-h-72 space-y-3 overflow-y-auto">
        {events.length === 0 && <p className="text-sm text-zinc-400">Nessun evento in programma.</p>}
        {[...days].map(([d, list]) => (
          <section key={d}>
            <h3 className="mb-1 text-xs font-semibold text-zinc-400 capitalize">{d}</h3>
            {list.map((e) => {
              const going = e.going.includes(myId);
              const where = voice.find((c) => c.id === e.channel_id);
              return (
                <div key={e.id} className="mb-1.5 rounded-xl border border-white/10 p-2 text-sm">
                  <p className="font-medium">{hour.format(new Date(e.starts_at))} · {e.title}</p>
                  {e.description && <p className="text-xs break-words text-zinc-400">{e.description}</p>}
                  {where && <button className="text-xs text-zinc-400 underline" onClick={() => { useApp.getState().openChannel(server.id, where.id); onClose(); }}>{where.name}</button>}
                  <p className="mt-1 text-[0.6875rem] text-zinc-500">{e.going.length === 0 ? "Nessuno partecipa" : `Partecipano: ${e.going.map((u) => users[u]?.name ?? "un utente").join(", ")}`}</p>
                  <span className="mt-1.5 flex gap-2">
                    <button className={small} onClick={() => void run(setGoing(server.id, e.id, myId, !going))}>{going ? "Non partecipo più" : "Partecipo"}</button>
                    {manage && <button className={`${small} text-rose-300`} onClick={() => void run(deleteEvent(e.id))}>Elimina</button>}
                  </span>
                </div>
              );
            })}
          </section>
        ))}
      </div>
      {manage && <NewEvent onCreate={(t, d, when, ch) => run(createEvent(server.id, t, d, when, ch))} channels={voice} />}
    </Modal>
  );
}

function NewEvent({ onCreate, channels }: { onCreate: (t: string, d: string, when: Date, ch: string | null) => Promise<unknown> | void; channels: { id: string; name: string }[] }) {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [when, setWhen] = useState("");
  const [ch, setCh] = useState("");
  return (
    <form className="space-y-2 border-t border-white/10 pt-3" onSubmit={(e) => { e.preventDefault(); void onCreate(title.trim(), desc.trim(), new Date(when), ch || null); setTitle(""); setDesc(""); }}>
      <input required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nome dell’evento" aria-label="Nome dell’evento" className={field} />
      <input maxLength={300} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Descrizione" aria-label="Descrizione" className={field} />
      <input required type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="Quando" className={field} />
      <select value={ch} onChange={(e) => setCh(e.target.value)} aria-label="Dove" className={field}>
        <option value="">Nessun canale</option>
        {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <button className={primary}>Crea evento</button>
    </form>
  );
}

export function LeaderboardDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const users = useData((s) => s.users);
  const [rows, setRows] = useState<{ user_id: string; xp: number }[] | null>(null);
  useEffect(() => void listXp(server.id).then(setRows, () => setRows([])), [server.id]);
  return (
    <Modal title="Classifica" onClose={onClose}>
      <p className="text-xs text-zinc-400">Si guadagna esperienza scrivendo, al massimo una volta al minuto.</p>
      <ol className="max-h-72 space-y-1.5 overflow-y-auto">
        {rows?.length === 0 && <li className="text-sm text-zinc-400">Ancora nessuno.</li>}
        {rows?.map((r, i) => (
          <li key={r.user_id} className="text-sm">
            <span className="flex justify-between"><span>{i + 1}. {users[r.user_id]?.name ?? "un utente"}</span><span className="text-zinc-400">Livello {levelOf(r.xp)} · {r.xp} punti</span></span>
            <span className="mt-1 block h-1 rounded bg-white/10"><span className="block h-1 rounded bg-white/50" style={{ width: `${Math.round(levelProgress(r.xp) * 100)}%` }} /></span>
          </li>
        ))}
      </ol>
    </Modal>
  );
}

/** Si apre da solo la prima volta che entri in un server con domande di benvenuto. */
export function WelcomeGate({ server }: { server: Server }) {
  const myId = useData((s) => s.me.id);
  const [questions, setQuestions] = useState<WelcomeQuestion[]>([]);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const pending = server.unwelcomed.includes(myId) && server.ownerId !== myId;
  useEffect(() => {
    if (pending) void listWelcome(server.id).then((q) => (q.length ? setQuestions(q) : answerWelcome(server.id, [])), () => {});
    else setQuestions([]);
  }, [pending, server.id]);
  if (!pending || questions.length === 0) return null;
  const send = (ids: string[]) => answerWelcome(server.id, ids).catch((e) => setError(msg(e)));
  return (
    <Modal title={`Benvenuto in ${server.name}`} onClose={() => void send([])}>
      {questions.map((q) => (
        <fieldset key={q.id} className="space-y-1">
          <legend className="text-sm font-medium">{q.question}</legend>
          {q.answers.map((a) => (
            <label key={a.id} className="flex items-center gap-2 text-sm">
              <input type="radio" name={q.id} checked={picked[q.id] === a.id} onChange={() => setPicked({ ...picked, [q.id]: a.id })} />
              {a.label}
            </label>
          ))}
        </fieldset>
      ))}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <button className={primary} onClick={() => void send(Object.values(picked))}>Fatto</button>
    </Modal>
  );
}
