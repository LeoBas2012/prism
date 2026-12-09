import { ChessBishop, ChessKing, ChessKnight, ChessPawn, ChessQueen, ChessRook } from "lucide-react";

const PIECES = { p: ChessPawn, n: ChessKnight, b: ChessBishop, r: ChessRook, q: ChessQueen, k: ChessKing };

/** Pezzo come disegno, non come carattere (su certi sistemi ♟ diventa un'emoji). */
export function ChessPiece({ type, white }: { type: keyof typeof PIECES; white: boolean }) {
  const Icon = PIECES[type];
  return <Icon aria-hidden className="size-3/4" strokeWidth={1.6} color={white ? "#1f1b2e" : "#efeaff"} fill={white ? "#ffffff" : "#1f1b2e"} />;
}
