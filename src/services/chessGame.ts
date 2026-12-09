import { Chess } from "chess.js";
import { type Event, seats } from "./activity.ts";

// Separato da activity.ts: chess.js pesa, e serve solo a chi apre o vede una partita.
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
