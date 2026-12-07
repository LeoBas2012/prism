import { motion } from "framer-motion";
import { Fragment } from "react";
import { HOME, servers } from "../mocks/data";
import { useApp } from "../stores/app";
import { PrismLogo } from "./PrismLogo";

export function ServerRail() {
  const serverId = useApp((s) => s.serverId);
  const select = useApp((s) => s.selectServer);
  return (
    <nav aria-label="Server" className="flex w-[72px] shrink-0 flex-col items-center gap-2 bg-black/40 py-3">
      {servers.map((server) => {
        const active = server.id === serverId;
        return (
          <Fragment key={server.id}>
            <div className="relative flex w-full justify-center">
              {active && (
                <motion.span
                  layoutId="rail-pill"
                  className="absolute top-2 left-0 h-8 w-1 rounded-r-full bg-violet shadow-[0_0_14px_3px_rgb(139_92_246/0.8)]"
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
                className="glass-raised grid size-12 place-items-center font-display text-sm font-semibold"
                style={active ? { background: `linear-gradient(140deg, ${server.color}cc, ${server.color}44)` } : undefined}
              >
                {server.id === HOME ? <PrismLogo size={28} /> : server.name.split(" ").map((w) => w[0]).join("")}
              </motion.button>
            </div>
            {server.id === HOME && <hr className="w-8 border-white/10" />}
          </Fragment>
        );
      })}
    </nav>
  );
}
