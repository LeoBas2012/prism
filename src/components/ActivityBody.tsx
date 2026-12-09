import { Circle, Eraser, Pencil, Type, X } from "lucide-react";
import { type PointerEvent, useRef, useState } from "react";
import { boardItems, type Event, type Kind, trisGame } from "../services/activity";
import { chessGame } from "../services/chessGame";
import { expected, watchState } from "../services/watch";
import { useData } from "../stores/data";
import type { Message } from "../types";
import { primary } from "./AuthScreen";
import { type Live, NAMES, serverNow, useActivity } from "./Activity";
import { ChessPiece } from "./ChessPiece";
import { Modal } from "./Dialogs";

const COLORS = ["#111111", "#ef4444", "#22c55e", "#3b82f6", "#eab308", "#8b5cf6", "#ffffff"];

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

function describe(row: Live["row"], events: Event[], me: string, users: ReturnType<typeof useData.getState>["users"]) {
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
  return { tris, chess, guest, seat, status };
}

function Game({ row, events, act }: Live) {
  const me = useData((s) => s.me.id);
  const users = useData((s) => s.users);
  const [from, setFrom] = useState<string | null>(null);
  const { tris, chess, guest, seat, status } = describe(row, events, me, users);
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
              {cell === 0 ? <X aria-hidden size={30} strokeWidth={2.4} className="text-violet" /> : cell === 1 ? <Circle aria-hidden size={26} strokeWidth={2.6} className="text-cyan" /> : null}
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
                className={`grid aspect-square place-items-center leading-none ${dark ? "bg-[#7c6aa8]" : "bg-[#d9d2e9]"} ${from === square ? "ring-4 ring-amber-400 ring-inset" : targets.includes(square) ? "ring-4 ring-emerald-500 ring-inset" : ""}`}
              >
                {piece && <ChessPiece type={piece.type} white={piece.color === "w"} />}
              </button>
            );
          })}
        </div>
      )}
      {seat !== null && guest && <button onClick={() => void act({ t: "reset" })} className="text-xs text-zinc-400 hover:text-white">Ricomincia</button>}
    </div>
  );
}

export function ActivityWindow({ message, kind, onClose }: { message: Message; kind: Kind; onClose: () => void }) {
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

const strokeStyle = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Anteprima in chat: la lavagna come è adesso, la partita in corso, il video in riproduzione. Non serve cliccare "Apri". */
export function ActivityPreview({ message, kind }: { message: Message; kind: Kind }) {
  const live = useActivity(message);
  const me = useData((s) => s.me.id);
  const users = useData((s) => s.users);
  if (!live.row) return null;
  const { row, events } = live as Live;

  if (kind === "board")
    return (
      <svg viewBox="0 0 1000 600" role="img" aria-label="Anteprima della lavagna" className="pointer-events-none mt-2 aspect-[5/3] w-full rounded-lg bg-white">
        {boardItems(events, row.creator_id).map((item) =>
          "points" in item ? (
            <polyline key={item.id} {...strokeStyle} points={item.points.join(" ")} stroke={item.color} strokeWidth={item.width} />
          ) : (
            <text key={item.id} x={item.x} y={item.y} fill={item.color} fontSize={28}>{item.text}</text>
          ),
        )}
      </svg>
    );

  if (kind === "watch") {
    const state = watchState(events);
    const track = state.current;
    if (!track) return <p className="mt-2 text-xs text-zinc-400">Nessun video in coda: apri e incolla un link.</p>;
    return (
      <div className="mt-2 flex items-center gap-3">
        {track.video ? <img src={`https://i.ytimg.com/vi/${track.video}/mqdefault.jpg`} alt="" loading="lazy" className="h-14 w-24 shrink-0 rounded-lg object-cover" /> : null}
        <span className="min-w-0 text-xs">
          <span className="block truncate font-medium text-zinc-100">{track.title}</span>
          <span className="text-zinc-400">
            {state.playing ? `In riproduzione, ${Math.floor(expected(state, serverNow()) / 60)}:${String(Math.floor(expected(state, serverNow()) % 60)).padStart(2, "0")}` : "In pausa"}
            {state.queue.length > 1 ? ` · ${state.queue.length - 1} in coda` : ""}
          </span>
        </span>
      </div>
    );
  }

  const { tris, chess, status } = describe(row, events, me, users);
  return (
    <div className="mt-2 flex items-center gap-3">
      {tris && (
        <div aria-hidden className="grid w-20 shrink-0 grid-cols-3 gap-1">
          {tris.cells.map((cell, i) => (
            <span key={i} className="grid aspect-square place-items-center rounded bg-white/10">
              {cell === 0 ? <X size={14} strokeWidth={2.6} className="text-violet" /> : cell === 1 ? <Circle size={12} strokeWidth={2.8} className="text-cyan" /> : null}
            </span>
          ))}
        </div>
      )}
      {chess && (
        <div aria-hidden className="grid w-32 shrink-0 grid-cols-8 overflow-hidden rounded">
          {Array.from({ length: 64 }, (_, i) => {
            const square = `${"abcdefgh"[i % 8]}${8 - Math.floor(i / 8)}`;
            const piece = chess.game.get(square as never);
            return (
              <span key={square} className={`grid aspect-square place-items-center ${(Math.floor(i / 8) + (i % 8)) % 2 === 1 ? "bg-[#7c6aa8]" : "bg-[#d9d2e9]"}`}>
                {piece && <ChessPiece type={piece.type} white={piece.color === "w"} />}
              </span>
            );
          })}
        </div>
      )}
      <p aria-live="polite" className="min-w-0 text-xs text-zinc-300">{status}</p>
    </div>
  );
}
