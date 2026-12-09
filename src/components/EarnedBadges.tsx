import { useEffect, useState } from "react";
import { earnedBadges } from "../stores/shop";

const LABELS: Record<string, [string, string]> = {
  pioniere: ["Pioniere", "Ha un account dai primi tempi di Prism"],
  veterano: ["Veterano", "Su Prism da più di 30 giorni"],
  costruttore: ["Costruttore", "Ha creato un server"],
  chiacchierone: ["Chiacchierone", "Più di 500 messaggi"],
  creatore: ["Creatore", "Ha pubblicato un oggetto nel negozio"],
};

// Una lettura per utente e per sessione: i distintivi cambiano di rado.
const seen = new Map<string, Promise<string[]>>();

/** Distintivi guadagnati, sotto il nome nella scheda. */
export function EarnedBadges({ userId }: { userId: string }) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    if (!seen.has(userId)) seen.set(userId, earnedBadges(userId).catch(() => (seen.delete(userId), [])));
    let live = true;
    void seen.get(userId)!.then((l) => live && setList(l));
    return () => void (live = false);
  }, [userId]);
  const shown = list.filter((k) => k in LABELS);
  if (!shown.length) return null;
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1">
      {shown.map((k) => (
        <li key={k} title={LABELS[k]![1]} className="rounded-full border border-white/10 px-2 py-0.5 text-[0.6875rem] text-zinc-300">
          {LABELS[k]![0]}
        </li>
      ))}
    </ul>
  );
}
