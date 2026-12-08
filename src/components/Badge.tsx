import type { User } from "../types";

/** Badge ed etichetta scelti dall'utente, accanto al nome. */
export function Badge({ user }: { user: User }) {
  return (
    <>
      {user.badge && <span aria-label="Badge" className="shrink-0 text-xs">{user.badge}</span>}
      {user.tag && <span className="shrink-0 rounded bg-violet/25 px-1 text-[0.625rem] font-semibold tracking-wide text-zinc-200 uppercase">{user.tag}</span>}
    </>
  );
}
