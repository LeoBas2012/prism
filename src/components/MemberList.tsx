import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useApp, useCurrent } from "../stores/app";
import { HOME, removeMember, useData } from "../stores/data";
import type { User } from "../types";
import { primary } from "./AuthScreen";
import { Avatar } from "./Avatar";
import { DangerButton } from "./DangerButton";

export function MemberList() {
  const { server } = useCurrent();
  const { users, online, me } = useData();
  const [card, setCard] = useState<{ user: User; top: number } | null>(null);
  const members = server.memberIds.flatMap((id) => users[id] ?? []);
  const groups = [
    { title: "Online", list: members.filter((u) => online.has(u.id)) },
    { title: "Offline", list: members.filter((u) => !online.has(u.id)) },
  ].filter((g) => g.list.length > 0);

  return (
    <motion.aside initial={{ width: 0 }} animate={{ width: 232 }} exit={{ width: 0 }} className="glass shrink-0 overflow-hidden border-y-0 border-r-0">
      <div className="h-full w-[232px] overflow-y-auto px-2 py-3" onScroll={() => setCard(null)}>
        {groups.map((g) => (
          <section key={g.title} className="mb-4">
            <h2 className="px-2 pb-1 text-xs font-semibold text-zinc-500">{g.title} ({g.list.length})</h2>
            {g.list.map((u) => (
              <button
                key={u.id}
                onClick={(e) => setCard({ user: u, top: Math.min(e.currentTarget.getBoundingClientRect().top, window.innerHeight - 220) })}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-white/5 ${online.has(u.id) ? "" : "opacity-45"}`}
              >
                <Avatar user={u} size={32} status />
                <span className="truncate">{u.name}</span>
              </button>
            ))}
          </section>
        ))}
      </div>
      {/* Portale: il backdrop-filter del pannello intrappolerebbe un figlio `fixed`. */}
      {createPortal(
        <AnimatePresence>
          {card && (
            <motion.div
              key="card"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              // Sfondo invisibile: un clic fuori chiude la scheda.
              className="fixed inset-0 z-20"
              onClick={() => setCard(null)}
            >
              <div onClick={(e) => e.stopPropagation()} style={{ top: card.top }} className="glass-raised fixed right-60 w-60 rounded-2xl p-4">
                <Avatar user={card.user} size={56} status />
                <p className="mt-2 font-display font-semibold">{card.user.name}</p>
                <p className="text-xs text-zinc-400">
                  {card.user.id === server.ownerId ? "Proprietario" : "Membro"} · {online.has(card.user.id) ? "Online" : "Offline"}
                </p>
                {card.user.id !== me.id && (
                  <button className={`${primary} mt-3`} onClick={() => useApp.getState().openChannel(HOME, `dm-${card.user.id}`)}>
                    Scrivi in privato
                  </button>
                )}
                {server.ownerId === me.id && card.user.id !== me.id && (
                  <DangerButton
                    key={card.user.id}
                    label="Espelli"
                    confirm="Confermi? Rigenera poi il codice invito"
                    action={async () => {
                      await removeMember(server.id, card.user.id);
                      setCard(null);
                    }}
                  />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </motion.aside>
  );
}
