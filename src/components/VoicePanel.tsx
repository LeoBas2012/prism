import { motion } from "framer-motion";
import { Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";
import { useApp } from "../stores/app";
import { useData } from "../stores/data";
import { useVoice } from "../stores/voice";
import type { Channel } from "../types";
import { Avatar } from "./Avatar";

export function VoicePanel({ channel }: { channel: Channel }) {
  const { muted, toggle } = useApp();
  const users = useData((s) => s.users);
  const myId = useData((s) => s.me.id);
  const { channelId, connected, people, speaking, error, join, leave } = useVoice();
  const joined = channelId === channel.id;
  const shown = joined ? people : [];

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-black/30">
      <header className="glass flex h-13 shrink-0 items-center gap-2 border-x-0 border-t-0 px-4">
        <Volume2 size={18} className="text-zinc-500" />
        <h2 className="font-display text-sm font-semibold">{channel.name}</h2>
      </header>
      <ul className="flex flex-1 flex-wrap content-center items-center justify-center gap-4 overflow-y-auto p-6">
        {shown.map((id) => {
          const user = users[id] ?? { id, name: "Utente", color: "#71717a" };
          return (
            <motion.li
              layout
              key={id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass flex w-44 flex-col items-center gap-3 rounded-2xl py-6"
            >
              <span
                data-speaking={speaking.includes(id)}
                className="rounded-full p-1 ring-2 ring-transparent transition-all duration-200 data-[speaking=true]:shadow-[0_0_30px_4px_rgb(139_92_246/0.65)] data-[speaking=true]:ring-violet"
              >
                <Avatar user={user} size={72} />
              </span>
              <span className="flex items-center gap-1.5 text-sm">
                {user.name}
                {id === myId && muted && <MicOff size={13} className="text-rose-400" />}
              </span>
            </motion.li>
          );
        })}
        {!connected && (
          <li className="text-sm text-zinc-500">{joined ? "Connessione…" : "Entra per parlare: si accenderà il microfono."}</li>
        )}
      </ul>
      {error && <p role="alert" className="mb-2 text-center text-xs text-rose-400">{error}</p>}
      <div className="glass-raised mx-auto mb-5 flex gap-2 rounded-full p-2">
        {joined ? (
          <>
            <button onClick={() => toggle("muted")} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm hover:bg-white/20">
              {muted ? <MicOff size={16} /> : <Mic size={16} />}
              {muted ? "Attiva microfono" : "Disattiva microfono"}
            </button>
            <button onClick={() => void leave()} className="flex items-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-sm hover:bg-rose-500">
              <PhoneOff size={16} /> Disconnetti
            </button>
          </>
        ) : (
          <button onClick={() => void join(channel.id)} className="rounded-full bg-indigo px-5 py-2 text-sm hover:bg-violet">
            Entra nel canale
          </button>
        )}
      </div>
    </main>
  );
}
