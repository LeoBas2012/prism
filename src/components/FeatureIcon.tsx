import { ChessKnight } from "lucide-react";
import type { Kind } from "../services/activity";

export type FeatureKind = Kind | "poll";

/** Colore di ogni funzionalità: sta solo nell'icona, il resto resta neutro. */
export const FEATURE_TINT: Record<FeatureKind, string> = { poll: "#38bdf8", board: "#a78bfa", tris: "#f472b6", chess: "#fbbf24", watch: "#fb7185" };

// Disegnate qui (24×24, tratto 1.75): un riempimento tenue dà corpo, il tratto la forma.
const DRAW: Record<Exclude<FeatureKind, "chess">, React.ReactNode> = {
  poll: (
    <>
      <rect x="3.5" y="4" width="10" height="4" rx="2" fill="currentColor" fillOpacity=".25" />
      <rect x="3.5" y="10" width="17" height="4" rx="2" fill="currentColor" fillOpacity=".25" />
      <rect x="3.5" y="16" width="7" height="4" rx="2" fill="currentColor" fillOpacity=".25" />
    </>
  ),
  board: (
    <>
      <rect x="3" y="3.5" width="18" height="13" rx="3.5" fill="currentColor" fillOpacity=".2" />
      <path d="M7 12.5c1.4-3.2 3-3.2 4 0s2.6 2 4.2-1.2" />
      <path d="M9 21l3-4.5 3 4.5" />
    </>
  ),
  tris: (
    <>
      <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" fillOpacity=".3" />
      <path d="M4.8 4.8l2.4 2.4M7.2 4.8L4.8 7.2" />
    </>
  ),
  watch: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="4.5" fill="currentColor" fillOpacity=".2" />
      <path d="M10 9.3v5.4l4.6-2.7z" fill="currentColor" />
    </>
  ),
};

export function FeatureIcon({ kind, size = 18 }: { kind: FeatureKind; size?: number }) {
  if (kind === "chess") return <ChessKnight size={size} strokeWidth={1.75} fill="currentColor" fillOpacity={0.2} aria-hidden />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {DRAW[kind]}
    </svg>
  );
}

/** L'icona dentro una piccola tessera di vetro, del suo colore. */
export function FeatureTile({ kind, size = 32 }: { kind: FeatureKind; size?: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-xl border border-white/10"
      style={{ width: size, height: size, color: FEATURE_TINT[kind], background: `linear-gradient(160deg, ${FEATURE_TINT[kind]}33, ${FEATURE_TINT[kind]}0d)`, boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.15)" }}
    >
      <FeatureIcon kind={kind} size={Math.round(size * 0.58)} />
    </span>
  );
}
