import { motion } from "framer-motion";
import { Mic, MicOff, MonitorOff, MonitorUp, PhoneOff, Video, VideoOff, Volume2 } from "lucide-react";
import { asMember } from "../services/roles";
import { useApp, useCurrent } from "../stores/app";
import { useData } from "../stores/data";
import { useVoice } from "../stores/voice";
import type { Channel } from "../types";
import { Avatar } from "./Avatar";
import { Badge } from "./Badge";
import { ScreenTile } from "./ScreenTile";

export function VoicePanel({ channel }: { channel: Channel }) {
  const { muted, toggle, volumes } = useApp();
  const everyone = useData((s) => s.users);
  const { server } = useCurrent();
  const person = (id: string) => asMember(server, everyone[id] ?? { id, name: "Utente", color: "#71717a" });
  const myId = useData((s) => s.me.id);
  const { channelId, connected, people, speaking, screens, cameras, error, join, leave, toggleShare, toggleCamera } = useVoice();
  const outside = useData((s) => s.voice[channel.id]);
  const joined = channelId === channel.id;
  const shown = joined ? people : (outside ?? []);
  const sharing = screens.some((s) => s.id === myId);
  const filming = cameras.some((s) => s.id === myId);

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-black/30">
      <header className="glass flex h-13 shrink-0 items-center gap-2 border-x-0 border-t-0 px-4">
        <Volume2 size={18} className="text-zinc-500" />
        <h2 className="font-display text-sm font-semibold">{channel.name}</h2>
      </header>
      <ul className="flex flex-1 flex-wrap content-[safe_center] items-center justify-center gap-4 overflow-y-auto p-6">
        {joined &&
          screens.map((s) => (
            <li key={s.track.sid} className="flex w-full justify-center">
              <ScreenTile track={s.track} name={person(s.id).name} />
            </li>
          ))}
        {joined &&
          cameras.map((c) => (
            <li key={c.track.sid} className="flex w-72 justify-center">
              <ScreenTile track={c.track} name={person(c.id).name} mirror={c.id === myId} />
            </li>
          ))}
        {shown.map((id) => {
          const user = person(id);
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
                className="rounded-full p-1 ring-2 ring-transparent transition-all duration-200 data-[speaking=true]:shadow-[0_0_30px_4px_rgb(from_var(--color-violet)_r_g_b/0.65)] data-[speaking=true]:ring-violet"
              >
                <Avatar user={user} size={72} />
              </span>
              <span className="flex items-center gap-1.5 text-sm">
                {user.name}
                <Badge user={user} />
                {id === myId && muted && <MicOff size={13} className="text-rose-400" />}
              </span>
              {joined && id !== myId && (
                <label className="flex w-full items-center gap-2 px-4 text-xs text-zinc-400">
                  <input
                    type="range"
                    min={0}
                    max={200}
                    step={5}
                    value={Math.round((volumes[id] ?? 1) * 100)}
                    onChange={(e) => useApp.setState({ volumes: { ...volumes, [id]: Number(e.target.value) / 100 } })}
                    aria-label={`Volume di ${user.name}`}
                    className="min-w-0 flex-1 accent-violet"
                  />
                  <span className="w-9 text-right tabular-nums">{Math.round((volumes[id] ?? 1) * 100)}%</span>
                </label>
              )}
            </motion.li>
          );
        })}
        {!connected && (
          <li className="w-full text-center text-sm text-zinc-500">{joined ? "Connessione…" : "Entra per parlare: si accenderà il microfono."}</li>
        )}
      </ul>
      {error && <p role="alert" className="mb-2 text-center text-xs text-rose-400">{error}</p>}
      <div className="glass-raised mx-auto mb-5 flex shrink-0 flex-wrap justify-center gap-2 rounded-3xl p-2">
        {joined ? (
          <>
            <button onClick={() => toggle("muted")} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm hover:bg-white/20">
              {muted ? <MicOff size={16} /> : <Mic size={16} />}
              {muted ? "Attiva microfono" : "Disattiva microfono"}
            </button>
            {connected && (
              <button onClick={() => void toggleCamera()} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm hover:bg-white/20">
                {filming ? <VideoOff size={16} /> : <Video size={16} />}
                {filming ? "Spegni webcam" : "Webcam"}
              </button>
            )}
            {connected && (
              <button onClick={() => void toggleShare()} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm hover:bg-white/20">
                {sharing ? <MonitorOff size={16} /> : <MonitorUp size={16} />}
                {sharing ? "Interrompi" : "Condividi schermo"}
              </button>
            )}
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
