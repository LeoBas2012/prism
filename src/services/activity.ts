import { Chess } from "chess.js";

export type Kind = "board" | "tris" | "chess" | "watch";
/** Il messaggio che porta l'attività: si riconosce da questo testo. */
export const TITLES: Record<Kind, string> = { board: "🎨 **Lavagna**", tris: "⭕ **Tris**", chess: "♟️ **Scacchi**", watch: "📺 **YouTube insieme**" };
export const kindOf = (content: string) => (Object.keys(TITLES) as Kind[]).find((k) => TITLES[k] === content) ?? null;

export interface Event {
  id: number;
  user: string;
  /** Quando il server l'ha ricevuto. */
  at?: number;
  data: Record<string, unknown>;
}

export type Item =
  | { id: number; points: number[]; color: string; width: number }
  | { id: number; text: string; x: number; y: number; color: string };

const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Cosa c'è sulla lavagna. I dati arrivano da altre persone: si controlla ogni campo. */
export function boardItems(events: Event[], creator: string) {
  let items: Item[] = [];
  for (const { id, user, data: d } of events) {
    if (d.t === "clear" && user === creator) items = [];
    const color = typeof d.color === "string" && /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : "#111111";
    if (d.t === "line" && Array.isArray(d.points) && d.points.length >= 2 && d.points.every(number))
      items.push({ id, points: d.points, color, width: number(d.width) ? Math.min(Math.max(d.width, 1), 60) : 4 });
    if (d.t === "text" && typeof d.text === "string" && number(d.x) && number(d.y))
      items.push({ id, text: d.text.slice(0, 120), x: d.x, y: d.y, color });
  }
  return items;
}

// Chi non è il creatore e preme "Gioco io" per primo diventa il secondo giocatore.
function seats<S>(events: Event[], creator: string, start: () => S, move: (state: S, player: 0 | 1, data: Event["data"]) => void) {
  let guest: string | null = null;
  let state = start();
  for (const { user, data } of events) {
    if (data.t === "join" && !guest && user !== creator) guest = user;
    const player = user === creator ? 0 : user === guest ? 1 : null;
    if (player === null) continue;
    if (data.t === "reset") state = start();
    if (data.t === "move" && guest) move(state, player, data);
  }
  return { guest, state };
}

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export function trisGame(events: Event[], creator: string) {
  const start = () => ({ cells: Array<0 | 1 | null>(9).fill(null), turn: 0 as 0 | 1, winner: null as 0 | 1 | null });
  const { guest, state } = seats(events, creator, start, (s, player, d) => {
    const cell = d.cell;
    if (s.winner !== null || player !== s.turn || typeof cell !== "number" || s.cells[cell] !== null) return;
    s.cells[cell] = player;
    if (LINES.some((line) => line.every((i) => s.cells[i] === player))) s.winner = player;
    s.turn = player === 0 ? 1 : 0;
  });
  return { guest, ...state, over: state.winner !== null || state.cells.every((c) => c !== null) };
}

/** Il creatore ha i bianchi. Le mosse non valide si ignorano allo stesso modo per tutti. */
export function chessGame(events: Event[], creator: string) {
  const { guest, state } = seats(events, creator, () => new Chess(), (game, player, d) => {
    if ((game.turn() === "w" ? 0 : 1) !== player) return;
    try {
      game.move({ from: String(d.from), to: String(d.to), promotion: "q" });
    } catch {
      // mossa illegale
    }
  });
  return { guest, game: state };
}
