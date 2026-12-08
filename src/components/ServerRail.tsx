import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { Fragment, useState } from "react";
import { channelsOf, useApp, useCurrent } from "../stores/app";
import { HOME, useData } from "../stores/data";
import { useUnread } from "../stores/unread";
import { AddServerDialog } from "./Dialogs";
import { PrismLogo } from "./PrismLogo";

export function ServerRail() {
  const servers = useData((s) => s.servers);
  const serverId = useCurrent().server.id;
  const [adding, setAdding] = useState(false);
  const select = useApp((s) => s.selectServer);
  const unread = useUnread((s) => s.byChannel);
  return (
    <nav aria-label="Server" className="flex w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-black/40 py-3">
      {servers.map((server) => {
        const active = server.id === serverId;
        const mentions = channelsOf(server).reduce((n, c) => n + (unread[c.id]?.mentions ?? 0), 0);
        return (
          <Fragment key={server.id}>
            <div className="relative flex w-full justify-center">
              {active && (
                <motion.span
                  layoutId="rail-pill"
                  className="absolute top-2 left-0 h-8 w-1 rounded-r-full bg-violet shadow-[0_0_14px_3px_rgb(from_var(--color-violet)_r_g_b/0.8)]"
                />
              )}
              <motion.button
                onClick={() => select(server.id)}
                title={server.name}
                aria-label={server.name}
                aria-current={active}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.94 }}
                animate={{ borderRadius: active ? 14 : 24 }}
                className="glass-raised grid size-12 place-items-center overflow-hidden font-display text-sm font-semibold"
                style={active ? { background: `linear-gradient(140deg, ${server.color}cc, ${server.color}44)` } : undefined}
              >
                {server.id === HOME ? <PrismLogo size={28} /> : server.icon ? <img src={server.icon} alt="" className="size-full object-cover" /> : server.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 3)}
              </motion.button>
              {mentions > 0 && (
                <span role="img" aria-label={`${mentions} menzioni`} className="pointer-events-none absolute right-2 bottom-0 grid h-4 min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[0.625rem] font-bold">
                  {mentions > 99 ? "99+" : mentions}
                </span>
              )}
            </div>
            {server.id === HOME && <hr className="w-8 border-white/10" />}
          </Fragment>
        );
      })}
      <button onClick={() => setAdding(true)} title="Aggiungi server" aria-label="Aggiungi server" className="glass-raised grid size-12 shrink-0 place-items-center rounded-full text-emerald-400 hover:bg-emerald-500/20">
        <Plus size={20} />
      </button>
      {adding && <AddServerDialog onClose={() => setAdding(false)} />}
    </nav>
  );
}
