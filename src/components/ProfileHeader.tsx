import type { User } from "../types";
import { Avatar } from "./Avatar";
import { Badge } from "./Badge";

/** Le chiavi sono quelle salvate nel database dalla 0.5.0. */
export const EFFECTS: Record<string, string> = {
  sparkles: "Costellazione",
  hearts: "Aurora",
  snow: "Ologramma",
  confetti: "Onda d’energia",
};

/** Cima della scheda utente: banner, avatar, nome ed eventuale effetto. */
export function ProfileHeader({ user, username }: { user: User; username: string }) {
  const effect = user.effect && user.effect in EFFECTS ? user.effect : null;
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
        <div aria-hidden className={`effect effect-${effect}`}>
          {/* Posizioni e ritardi fissi: sparsi senza numeri casuali. */}
          {Array.from({ length: effect === "sparkles" ? 18 : 3 }, (_, i) => (
            <span key={i} style={{ left: `${(i * 37) % 96}%`, top: `${(i * 53) % 92}%`, animationDelay: `${(i % 6) * 0.35}s` }} />
          ))}
        </div>
      )}
    </>
  );
}
