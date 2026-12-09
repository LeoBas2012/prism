import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { createPortal } from "react-dom";
import { asMember, can, memberGroups, rolesOf, STATUS, statusOf } from "../services/roles";
import { useApp, useCurrent } from "../stores/app";
import { HOME, useData } from "../stores/data";
import { approveMember, assignRole, banMember, kickMember, timeoutMember } from "../stores/manage";
import { primary } from "./AuthScreen";
import { Avatar } from "./Avatar";
import { Badge } from "./Badge";
import { DangerButton } from "./DangerButton";
import type { Server } from "../types";
import { ProfileHeader } from "./ProfileHeader";

const MODERATION = ["canKick", "canBan", "canTimeout", "canDelete"] as const;
const SILENCE: [number, string][] = [[10, "10 minuti"], [60, "1 ora"], [1440, "1 giorno"], [10080, "1 settimana"], [0, "Togli il silenzio"]];
const until = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Azioni di moderazione sulla scheda di un membro, in base ai permessi di chi guarda. */
function Moderate({ server, userId, onDone, onError }: { server: Server; userId: string; onDone: () => void; onError: (message: string) => void }) {
  const me = useData((s) => s.me);
  const fail = (e: unknown) => onError(e instanceof Error ? e.message : String(e));
  const silenced = server.timeouts[userId];
  const pending = server.quarantineHours > 0 && !server.approved.includes(userId);
  return (
    <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
      {can(server, me.id, "canTimeout") && (
        <>
          {silenced && <p className="text-xs text-amber-300">Silenziato fino al {until.format(new Date(silenced))}</p>}
          <select
            aria-label="Silenzia"
            value=""
            onChange={(e) => e.target.value && timeoutMember(server.id, userId, Number(e.target.value) - 1).catch(fail)}
            className="w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs outline-none focus:border-violet"
          >
            <option value="" className="bg-slab">Silenzia…</option>
            {SILENCE.filter(([m]) => m > 0 || silenced).map(([m, label]) => (
              // Il valore parte da 1: lo zero del "Togli" non deve confondersi con "nessuna scelta".
              <option key={m} value={m + 1} className="bg-slab">{label}</option>
            ))}
          </select>
          {pending && (
            <button className="w-full rounded-xl glass-button px-3 py-1.5 text-xs font-medium" onClick={() => approveMember(server.id, userId).catch(fail)}>
              Approva (esce dalla quarantena)
            </button>
          )}
        </>
      )}
      {can(server, me.id, "canKick") && <DangerButton label="Espelli" confirm="Confermi?" action={() => kickMember(server.id, userId).then(onDone)} />}
      {can(server, me.id, "canBan") && <DangerButton label="Banna" confirm="Confermi? Non potrà rientrare" action={() => banMember(server.id, userId, "").then(onDone)} />}
    </div>
  );
}

export function MemberList() {
  const { server } = useCurrent();
  const mirrored = useApp((s) => s.look.sidebarRight);
  const { users, online, me, games } = useData();
  const [selected, setCard] = useState<{ id: string; top: number } | null>(null);
  const [error, setError] = useState("");
  const members = server.memberIds.flatMap((id) => (users[id] ? asMember(server, users[id]) : []));
  const groups = memberGroups(server, members, online);
  // Si rilegge dai dati: ruoli e stato nella scheda aperta restano aggiornati.
  const card = selected && users[selected.id] ? { user: asMember(server, users[selected.id]!), top: selected.top } : null;

  return (
    <motion.aside initial={{ width: 0 }} animate={{ width: 232 }} exit={{ width: 0 }} className="members glass shrink-0 overflow-hidden border-y-0 border-r-0">
      <div className="h-full w-[232px] overflow-y-auto px-2 py-3" onScroll={() => setCard(null)}>
        {groups.map((g) => (
          <section key={g.key} className="mb-4">
            <h2 className="px-2 pb-1 text-xs font-semibold text-zinc-500">{g.title} ({g.list.length})</h2>
            {g.list.map((u) => (
              <button
                key={u.id}
                onClick={(e) => {
                  setError("");
                  setCard({ id: u.id, top: Math.max(48, Math.min(e.currentTarget.getBoundingClientRect().top, window.innerHeight - 480)) });
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/5 ${g.key === "offline" ? "opacity-45" : ""}`}
              >
                <Avatar user={u} size={32} status />
                <span className="min-w-0">
                  <span className="flex items-center gap-1">
                    <span className="truncate" style={{ color: rolesOf(server, u.id)[0]?.color }}>{u.name}</span>
                    <Badge user={u} />
                  </span>
                  {games[u.id] && <span className="block truncate text-xs text-emerald-400">Gioca a {games[u.id]}</span>}
                  {g.key !== "offline" && !games[u.id] && u.customStatus && <span className="block truncate text-xs text-zinc-500">{u.customStatus}</span>}
                </span>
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
              <motion.div
                key={card.user.id}
                initial={{ opacity: 0, x: mirrored ? -30 : 30, rotateY: mirrored ? 35 : -35, scale: 0.9 }}
                animate={{ opacity: 1, x: 0, rotateY: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 22 }}
                onClick={(e) => e.stopPropagation()}
                style={{ top: card.top, transformPerspective: 900, transformOrigin: mirrored ? "left center" : "right center" }}
                className={`glass-raised fixed ${mirrored ? "left-60" : "right-60"} max-h-[29rem] w-60 max-md:right-auto max-md:left-1/2 max-md:-translate-x-1/2 overflow-x-hidden overflow-y-auto rounded-2xl p-4`}>
                <ProfileHeader user={card.user} username={users[card.user.id]!.name} />
                <p className="text-xs text-zinc-400">
                  {card.user.id === server.ownerId ? "Proprietario" : "Membro"} · {STATUS[statusOf(card.user, online.has(card.user.id))].label}
                </p>
                {games[card.user.id] && <p className="mt-2 text-sm text-emerald-400">Gioca a {games[card.user.id]}</p>}
                {card.user.customStatus && <p className="mt-2 text-sm break-words">{card.user.customStatus}</p>}
                {card.user.bio && <p className="mt-2 text-xs break-words whitespace-pre-wrap text-zinc-300">{card.user.bio}</p>}
                {server.roles.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-1">
                    {server.roles.map((r) => {
                      const has = rolesOf(server, card.user.id).some((x) => x.id === r.id);
                      const owner = server.ownerId === me.id;
                      if (!owner && !has) return null;
                      return (
                        <li key={r.id}>
                          <button
                            disabled={!owner}
                            aria-pressed={has}
                            title={owner ? (has ? "Togli ruolo" : "Assegna ruolo") : undefined}
                            onClick={() => assignRole(server.id, card.user.id, r.id, !has).catch((e) => setError(String(e)))}
                            className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs ${has ? "border-white/30 bg-white/10" : "border-white/10 text-zinc-500"}`}
                          >
                            <span className="size-2 rounded-full" style={{ background: r.color }} /> {r.name}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {error && <p role="alert" className="mt-1 text-xs text-rose-400">{error}</p>}
                {card.user.id !== me.id && (
                  <button className={`${primary} mt-3`} onClick={() => useApp.getState().openChannel(HOME, `dm-${card.user.id}`)}>
                    Scrivi in privato
                  </button>
                )}
                {card.user.id !== me.id && card.user.id !== server.ownerId && (server.ownerId === me.id || !MODERATION.some((p) => rolesOf(server, card.user.id).some((r) => r[p]))) && (
                  <Moderate server={server} userId={card.user.id} onDone={() => setCard(null)} onError={setError} />
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </motion.aside>
  );
}
