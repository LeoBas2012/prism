import type { User } from "../types";
import { Avatar } from "./Avatar";
import { Badge } from "./Badge";

export const EFFECTS: Record<string, { label: string; symbol: string }> = {
  sparkles: { label: "Scintille", symbol: "✨" },
  hearts: { label: "Cuori", symbol: "💜" },
  snow: { label: "Neve", symbol: "❄️" },
  confetti: { label: "Coriandoli", symbol: "🎉" },
};

/** Cima della scheda utente: banner, avatar, nome ed eventuale effetto. */
export function ProfileHeader({ user, username }: { user: User; username: string }) {
  const effect = EFFECTS[user.effect ?? ""];
  return (
    <>
      <div className="-mx-4 -mt-4 h-20 bg-cover bg-center" style={{ background: `linear-gradient(140deg, ${user.color}, ${user.color}33)` }}>
        {user.banner && <img src={user.banner} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="relative -mt-7">
        <Avatar user={user} size={56} status />
      </div>
      <p className="mt-2 flex items-center gap-1.5 font-display font-semibold">
        <span className="truncate">{user.name}</span>
        <Badge user={user} />
      </p>
      {user.name !== username && <p className="text-xs text-zinc-500">@{username}</p>}
      {effect && (
        <div aria-hidden className="effect">
          {Array.from({ length: 14 }, (_, i) => (
            // Posizioni e ritardi fissi: sparsi senza bisogno di numeri casuali.
            <span key={i} style={{ left: `${(i * 37) % 95}%`, animationDelay: `${(i % 7) * 0.18}s`, fontSize: `${0.7 + (i % 3) * 0.2}rem` }}>
              {effect.symbol}
            </span>
          ))}
        </div>
      )}
    </>
  );
}
