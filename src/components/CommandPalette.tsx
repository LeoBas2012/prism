import { AnimatePresence, motion } from "framer-motion";
import { AtSign, Hash, Layers, MessagesSquare, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { channelsOf, useApp } from "../stores/app";
import { useData } from "../stores/data";
import { useVoice } from "../stores/voice";
import type { Server } from "../types";

const icons = { text: Hash, voice: Volume2, dm: AtSign, forum: MessagesSquare, thread: MessagesSquare, server: Layers };

const entriesOf = (servers: Server[]) => servers.flatMap((s) => [
  { key: s.id, label: s.name, hint: "Server", icon: icons.server, serverId: s.id, channelId: null as string | null },
  ...channelsOf(s).map((c) => ({ key: c.id, label: c.name, hint: s.name, icon: icons[c.kind], serverId: s.id, channelId: c.id as string | null })),
]);

function Dialog() {
  const entries = entriesOf(useData((s) => s.servers));
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const q = query.trim().toLowerCase();
  const results = entries.filter((e) => `${e.label} ${e.hint}`.toLowerCase().includes(q));

  const close = () => useApp.setState({ paletteOpen: false });
  const run = (i: number) => {
    const entry = results[i];
    if (!entry) return;
    const app = useApp.getState();
    if (entry.channelId) {
      app.openChannel(entry.serverId, entry.channelId);
      if (entry.icon === icons.voice) void useVoice.getState().join(entry.channelId);
    }
    else app.selectServer(entry.serverId);
    close();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 flex justify-center bg-black/50 pt-[14vh] backdrop-blur-md"
      onMouseDown={close}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Salta a"
        initial={{ scale: 0.96, y: -10 }}
        animate={{ scale: 1, y: 0 }}
        onMouseDown={(e) => e.stopPropagation()}
        className="glass-raised h-fit w-[34rem] overflow-hidden rounded-2xl"
      >
        <input
          autoFocus
          value={query}
          placeholder="Salta a canale, server o messaggio diretto…"
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (step && results.length) {
              e.preventDefault();
              setIndex((i) => (i + step + results.length) % results.length);
            }
            if (e.key === "Enter") run(index);
            if (e.key === "Escape") close();
            if (e.key === "Tab") e.preventDefault();
          }}
          className="w-full border-b border-white/10 bg-transparent px-4 py-3.5 outline-none!"
        />
        <ul className="max-h-80 overflow-y-auto p-2">
          {results.map(({ key, label, hint, icon: Icon }, i) => (
            <li key={key} ref={i === index ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}>
              <button
                onMouseMove={() => setIndex(i)}
                onClick={() => run(i)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm ${i === index ? "bg-violet/25" : ""}`}
              >
                <Icon size={16} className="text-zinc-400" />
                {label}
                <span className="ml-auto text-xs text-zinc-500">{hint}</span>
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-4 text-sm text-zinc-500">Nessun risultato per “{query}”.</li>}
        </ul>
      </motion.div>
    </motion.div>
  );
}

export function CommandPalette() {
  const open = useApp((s) => s.paletteOpen);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        useApp.getState().toggle("paletteOpen");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return <AnimatePresence>{open && <Dialog />}</AnimatePresence>;
}
