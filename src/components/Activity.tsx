import { Eraser, Pencil, Type } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { boardItems, chessGame, type Event, type Kind, kindOf, TITLES, trisGame } from "../services/activity";
import { supabase } from "../services/supabase";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import { useWatch } from "../stores/watch";
import type { Message } from "../types";
import { primary } from "./AuthScreen";
import { Modal } from "./Dialogs";

const NAMES: Record<Kind, string> = { board: "Lavagna", tris: "Tris", chess: "Scacchi", watch: "YouTube insieme" };

/** Il messaggio con l'attività e, accanto, la sua riga nel database. */
export async function sendActivity(channelId: string, kind: Kind) {
  const id = crypto.randomUUID();
  if (!(await useMessages.getState().send(channelId, TITLES[kind], undefined, id))) return;
  const target = channelId.startsWith("dm-") ? { dm_id: id } : { message_id: id };
  const { error } = await supabase.from("activities").insert({ kind, ...target });
  if (error) useMessages.setState({ error: `Attività non creata: ${error.message}` });
}

interface Row {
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

const COLORS = ["#111111", "#ef4444", "#22c55e", "#3b82f6", "#eab308", "#8b5cf6", "#ffffff"];
type Live = ReturnType<typeof useActivity> & { row: Row };

function Board({ row, events, act, share, channelId }: Live & { channelId: string }) {
  const me = useData((s) => s.me.id);
  const users = useData((s) => s.users);
  const memberIds = useData(
    (s) => s.servers.find((x) => x.threads.some((t) => t.id === channelId) || x.categories.some((c) => c.channels.some((ch) => ch.id === channelId)))?.memberIds,
  );
  const [color, setColor] = useState(COLORS[0]!);
  const [width, setWidth] = useState(4);
  const [tool, setTool] = useState<"pen" | "text">("pen");
  const [text, setText] = useState("");
  const [drawing, setDrawing] = useState<number[]>([]);
  const points = useRef<number[]>([]);
  const sent = useRef(0);
  const owner = row.creator_id === me;
  const allowed = owner || row.everyone || row.editors.includes(me);
  const others = (channelId.startsWith("dm-") ? [channelId.slice(3)] : (memberIds ?? [])).filter((id) => id !== row.creator_id && users[id]);

  const at = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [Math.round(((e.clientX - box.left) / box.width) * 1000), Math.round(((e.clientY - box.top) / box.height) * 600)] as const;
  };
  // Il tratto parte a pezzi, così gli altri lo vedono mentre si disegna.
  const flush = () => {
    void act({ t: "line", color, width, points: points.current });
    points.current = points.current.slice(-2);
    sent.current = Date.now();
  };
  const stroke = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

  return (
    <>
      {allowed ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button aria-label="Penna" aria-pressed={tool === "pen"} onClick={() => setTool("pen")} className="rounded-lg p-1.5 aria-pressed:bg-violet/30"><Pencil size={16} /></button>
          <button aria-label="Testo" aria-pressed={tool === "text"} onClick={() => setTool("text")} className="rounded-lg p-1.5 aria-pressed:bg-violet/30"><Type size={16} /></button>
          {COLORS.map((c) => (
            <button key={c} aria-label={c === "#ffffff" ? "Gomma (bianco)" : `Colore ${c}`} aria-pressed={c === color} onClick={() => setColor(c)} style={{ background: c }} className="size-5 rounded-full border border-white/30 aria-pressed:ring-2 aria-pressed:ring-violet" />
          ))}
          <input type="range" aria-label="Spessore" min={2} max={40} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="w-20 accent-violet" />
          {tool === "text" && <input aria-label="Testo da scrivere" placeholder="Scrivi, poi tocca la lavagna" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2 py-1" />}
          {owner && <button onClick={() => void act({ t: "clear" })} className="ml-auto flex items-center gap-1 text-rose-400"><Eraser size={14} /> Cancella tutto</button>}
        </div>
      ) : (
        <p className="text-xs text-zinc-400">Stai guardando: il creatore può darti il permesso di disegnare.</p>
      )}
      <svg
        viewBox="0 0 1000 600"
        role="img"
        aria-label="Disegno condiviso"
        className={`aspect-[5/3] w-full shrink-0 touch-none rounded-lg bg-white select-none ${allowed ? "cursor-crosshair" : ""}`}
        onPointerDown={(e) => {
          if (!allowed) return;
          const [x, y] = at(e);
          if (tool === "text") {
            if (text.trim()) void act({ t: "text", text: text.trim(), x, y, color }).then(() => setText(""));
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          points.current = [x, y];
          sent.current = Date.now();
          setDrawing([x, y]);
        }}
        onPointerMove={(e) => {
          if (!points.current.length) return;
          const point = at(e);
          points.current.push(...point);
          setDrawing((d) => [...d, ...point]);
          if (Date.now() - sent.current > 400 || points.current.length >= 400) flush();
        }}
        onPointerUp={() => {
          // Un solo clic lascia un punto.
          if (points.current.length === 2) points.current.push(...points.current);
          if (points.current.length > 2) flush();
          points.current = [];
          setDrawing([]);
        }}
      >
        {boardItems(events, row.creator_id).map((item) =>
          "points" in item ? (
            <polyline key={item.id} {...stroke} points={item.points.join(" ")} stroke={item.color} strokeWidth={item.width} />
          ) : (
            <text key={item.id} x={item.x} y={item.y} fill={item.color} fontSize={28}>{item.text}</text>
          ),
        )}
        {drawing.length > 0 && <polyline {...stroke} points={drawing.join(" ")} stroke={color} strokeWidth={width} />}
      </svg>
      {owner && (
        <fieldset className="max-h-24 shrink-0 overflow-y-auto text-xs">
          <legend className="mb-1 text-zinc-400">Chi può disegnare oltre a te</legend>
          <label className="mr-3 inline-flex items-center gap-1">
            <input type="checkbox" checked={row.everyone} onChange={() => void share({ everyone: !row.everyone })} className="accent-violet" /> Tutti
          </label>
          {!row.everyone && others.map((id) => (
            <label key={id} className="mr-3 inline-flex items-center gap-1">
              <input type="checkbox" checked={row.editors.includes(id)} onChange={() => void share({ editors: row.editors.includes(id) ? row.editors.filter((x) => x !== id) : [...row.editors, id] })} className="accent-violet" /> {users[id]!.name}
            </label>
          ))}
        </fieldset>
      )}
    </>
  );
}

const PIECES: Record<string, string> = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };

function Game({ row, events, act }: Live) {
  const me = useData((s) => s.me.id);
  const users = useData((s) => s.users);
  const [from, setFrom] = useState<string | null>(null);
  const tris = row.kind === "tris" ? trisGame(events, row.creator_id) : null;
  const chess = row.kind === "chess" ? chessGame(events, row.creator_id) : null;
  const guest = (tris ?? chess)!.guest;
  const seat = me === row.creator_id ? 0 : me === guest ? 1 : null;
  const name = (player: 0 | 1) => users[(player === 0 ? row.creator_id : guest) ?? ""]?.name ?? "…";

  let status: string;
  if (!guest) status = seat === 0 ? "In attesa di un avversario" : `${name(0)} cerca un avversario`;
  else if (tris) status = tris.winner !== null ? `Ha vinto ${name(tris.winner)}` : tris.over ? "Pareggio" : `Tocca a ${name(tris.turn)}`;
  else {
    const game = chess!.game;
    const turn = game.turn() === "w" ? 0 : 1;
    status = game.isCheckmate() ? `Scacco matto: ha vinto ${name(turn === 0 ? 1 : 0)}` : game.isDraw() ? "Patta" : `Tocca a ${name(turn)}${game.inCheck() ? " (scacco)" : ""}`;
  }
  const targets: string[] = chess && from ? chess.game.moves({ square: from as never, verbose: true }).map((m) => m.to) : [];
  const myColor = seat === 1 ? "b" : "w";

  return (
    <div className="flex flex-col items-center gap-3">
      <p aria-live="polite" className="text-sm">{status}</p>
      {!guest && seat !== 0 && <button onClick={() => void act({ t: "join" })} className={`${primary} max-w-40`}>Gioco io</button>}
      {tris && (
        <div className="grid w-56 grid-cols-3 gap-1.5">
          {tris.cells.map((cell, i) => (
            <button key={i} aria-label={`Casella ${i + 1}`} disabled={!guest || seat !== tris.turn || tris.over || cell !== null} onClick={() => void act({ t: "move", cell: i })} className="grid aspect-square place-items-center rounded-lg bg-white/10 text-4xl enabled:hover:bg-violet/30">
              {cell === 0 ? "✕" : cell === 1 ? "◯" : ""}
            </button>
          ))}
        </div>
      )}
      {chess && (
        <div className="grid w-full max-w-[22rem] grid-cols-8 overflow-hidden rounded-lg">
          {Array.from({ length: 64 }, (_, i) => {
            // Chi ha i neri vede la scacchiera dal suo lato.
            const j = seat === 1 ? 63 - i : i;
            const square = `${"abcdefgh"[j % 8]}${8 - Math.floor(j / 8)}`;
            const piece = chess.game.get(square as never);
            const dark = (Math.floor(j / 8) + (j % 8)) % 2 === 1;
            return (
              <button
                key={square}
                aria-label={`${square}${piece ? ` ${piece.color === "w" ? "bianco" : "nero"} ${piece.type}` : ""}`}
                onClick={() => {
                  if (!guest || seat === null || chess.game.turn() !== myColor) return;
                  if (from && targets.includes(square)) {
                    void act({ t: "move", from, to: square });
                    return setFrom(null);
                  }
                  setFrom(piece?.color === myColor ? square : null);
                }}
                className={`grid aspect-square place-items-center text-3xl leading-none ${dark ? "bg-[#7c6aa8]" : "bg-[#d9d2e9]"} ${from === square ? "ring-4 ring-amber-400 ring-inset" : targets.includes(square) ? "ring-4 ring-emerald-500 ring-inset" : ""}`}
              >
                {/* Glifi pieni per entrambi (︎: non come emoji), il colore lo dà il testo. */}
                {piece && <span aria-hidden className={piece.color === "w" ? "text-white [text-shadow:0_0_2px_#000,0_0_2px_#000]" : "text-black"}>{`${PIECES[piece.type]}︎`}</span>}
              </button>
            );
          })}
        </div>
      )}
      {seat !== null && guest && <button onClick={() => void act({ t: "reset" })} className="text-xs text-zinc-400 hover:text-white">Ricomincia</button>}
    </div>
  );
}

function ActivityWindow({ message, kind, onClose }: { message: Message; kind: Kind; onClose: () => void }) {
  const live = useActivity(message);
  return (
    <Modal title={NAMES[kind]} onClose={onClose} className={`flex max-h-[calc(100dvh-2rem)] flex-col gap-3 overflow-y-auto bg-slab/95! p-4 ${kind === "board" ? "w-[min(52rem,calc(100vw-1rem))]" : "w-[min(26rem,calc(100vw-1rem))]"}`}>
      {live.row ? (
        live.row.kind === "board" ? <Board {...(live as Live)} channelId={message.channelId} /> : <Game {...(live as Live)} />
      ) : (
        !live.error && <p className="text-sm text-zinc-400">Caricamento…</p>
      )}
      {live.error && <p role="alert" className="text-xs text-rose-400">{live.error}</p>}
      <button onClick={onClose} className="self-end text-xs text-zinc-400 hover:text-white">Chiudi</button>
    </Modal>
  );
}

export function ActivityCard({ message }: { message: Message }) {
  const kind = kindOf(message.content)!;
  const [open, setOpen] = useState(false);
  const author = useData((s) => s.users[message.authorId]?.name);
  return (
    <div className="glass-raised my-1 flex w-full max-w-sm items-center gap-3 rounded-xl p-3">
      <span aria-hidden className="text-2xl">{TITLES[kind].split(" ")[0]}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{NAMES[kind]}</span>
        <span className="block truncate text-xs text-zinc-500">di {author ?? "Utente"}</span>
      </span>
      <button onClick={() => (kind === "watch" ? useWatch.setState({ message }) : setOpen(true))} className="rounded-lg bg-indigo px-3 py-1 text-sm hover:bg-violet">Apri</button>
      {open && <ActivityWindow message={message} kind={kind} onClose={() => setOpen(false)} />}
    </div>
  );
}
