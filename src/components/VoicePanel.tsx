import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Captions, Circle, Hand, Mic, MicOff, MonitorOff, MonitorUp, PhoneOff, Music, Sparkles, Video, VideoOff, Volume2 } from "lucide-react";
import { BOARD_SOUNDS, preloadBoardSounds } from "../services/boardSounds";
import { onScreen } from "../services/onScreen";
import { asMember, can } from "../services/roles";
import { useApp, useCurrent } from "../stores/app";
import { supabase } from "../services/supabase";
import { useData } from "../stores/data";
import { assetsFor } from "../stores/assets";
import { SHARE, useVoice } from "../stores/voice";
import type { Channel } from "../types";
import { Avatar } from "./Avatar";
import { Badge } from "./Badge";
import { Elapsed } from "./Elapsed";
import { SoundIcon } from "./SoundIcon";
import { ScreenTile } from "./ScreenTile";
import { VoiceExtras } from "./VoiceExtras";

// I browser dei telefoni non permettono di condividere lo schermo.
const canShare = !!navigator.mediaDevices?.getDisplayMedia;

export function VoicePanel({ channel }: { channel: Channel }) {
  const { muted, toggle, volumes, shareQuality } = useApp();
  const [board, setBoard] = useState(false);
  const everyone = useData((s) => s.users);
  const { server } = useCurrent();
  const person = (id: string) => asMember(server, everyone[id] ?? { id, name: "Utente", color: "#71717a" });
  const myId = useData((s) => s.me.id);
  const { channelId, connected, people, speaking, screens, cameras, error, join, leave, toggleShare, toggleCamera, playSound, canPublish, stage, blur, toggleBlur, raiseHand, recording, toggleRecording, captions, toggleCaptions, lines } = useVoice();
  const manage = useData((s) => s.me.id === server.ownerId) || can(server, myId, "canManageChannels");
  const iRecord = recording.includes(myId);
  const iHand = stage.hands.includes(myId);
  // I sottotitoli scadono da soli: serve un ritocco anche senza nuovi messaggi.
  const [, tick] = useState(0);
  useEffect(() => {
    if (!captions) return;
    const t = setInterval(() => tick((n) => n + 1), 2000);
    return () => clearInterval(t);
  }, [captions]);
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
        {channel.isStage && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[0.6875rem] text-zinc-300">Palco</span>}
        {joined && <Elapsed className="ml-auto text-xs text-emerald-400" />}
      </header>
      {joined && recording.length > 0 && (
        <p role="status" className="flex items-center justify-center gap-2 bg-rose-500/15 py-1 text-xs text-rose-200">
          <Circle size={9} className="fill-rose-400 text-rose-400" />
          {recording.map((id) => (id === myId ? "Stai registrando" : `${person(id).name} sta registrando`)).join(" · ")} questa chiamata
        </p>
      )}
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
          const onStage = !channel.isStage || stage.speakers.includes(id) || id === server.ownerId;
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
                {channel.isStage && !onStage && <span title="Ascoltatore" className="text-xs text-zinc-500">·</span>}
                {channel.isStage && stage.hands.includes(id) && <Hand size={13} className="text-amber-300" aria-label="Mano alzata" />}
                {user.name}
                <Badge user={user} />
                {id === myId && muted && <MicOff size={13} className="text-rose-400" />}
              </span>
              {joined && channel.isStage && manage && id !== myId && (stage.hands.includes(id) || stage.speakers.includes(id)) && (
                <button className="rounded-xl glass-button px-3 py-1 text-xs" onClick={() => void supabase.rpc("stage_set", { cid: channel.id, uid: id, on_: !stage.speakers.includes(id) })}>
                  {stage.speakers.includes(id) ? "Fai scendere" : "Fai salire"}
                </button>
              )}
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
      {!channel.id.startsWith("call-") && <VoiceExtras key={channel.id} channelId={channel.id} joined={joined} />}
      {joined && captions && lines.some((l) => Date.now() - l.at < 8000) && (
        <div role="log" aria-live="polite" className="mx-auto mb-2 max-w-xl space-y-0.5 rounded-xl bg-black/60 px-3 py-1.5 text-center text-sm">
          {lines.filter((l) => Date.now() - l.at < 8000).map((l) => <p key={l.id}><span className="text-zinc-400">{person(l.id).name}:</span> {l.text}</p>)}
        </div>
      )}
      {error && <p role="alert" className="mb-2 text-center text-xs text-rose-400">{error}</p>}
      <div className="glass-raised mx-auto mb-5 flex shrink-0 flex-wrap justify-center gap-2 rounded-3xl p-2">
        {joined ? (
          <>
            {canPublish ? (
              <button onClick={() => toggle("muted")} className="flex items-center gap-2 rounded-full glass-button px-4 py-2 text-sm">
                {muted ? <MicOff size={16} /> : <Mic size={16} />}
                {muted ? "Attiva microfono" : "Disattiva microfono"}
              </button>
            ) : (
              <button onClick={() => void raiseHand(!iHand)} aria-pressed={iHand} className="flex items-center gap-2 rounded-full glass-button px-4 py-2 text-sm">
                <Hand size={16} /> {iHand ? "Abbassa la mano" : "Alza la mano"}
              </button>
            )}
            {connected && canPublish && (
              <button onClick={() => void toggleCamera()} className="flex items-center gap-2 rounded-full glass-button px-4 py-2 text-sm">
                {filming ? <VideoOff size={16} /> : <Video size={16} />}
                {filming ? "Spegni webcam" : "Webcam"}
              </button>
            )}
            {connected && canPublish && filming && (
              <button onClick={() => void toggleBlur()} aria-pressed={blur} className={`flex items-center gap-2 rounded-full glass-button px-4 py-2 text-sm ${blur ? "bg-white/15" : ""}`}>
                <Sparkles size={16} /> Sfondo sfocato
              </button>
            )}
            {connected && (
              <button onClick={() => void toggleCaptions()} aria-pressed={captions} title="Trascrive la tua voce con il servizio vocale del sistema e la mostra a chi ha i sottotitoli accesi" className={`flex items-center gap-2 rounded-full glass-button px-4 py-2 text-sm ${captions ? "bg-white/15" : ""}`}>
                <Captions size={16} /> Sottotitoli
              </button>
            )}
            {connected && (
              <button onClick={() => void toggleRecording()} aria-pressed={iRecord} title="Salva l'audio della chiamata sul tuo computer. Tutti nella stanza vengono avvisati." className={`flex items-center gap-2 rounded-full glass-button px-4 py-2 text-sm ${iRecord ? "bg-rose-500/20" : ""}`}>
                <Circle size={14} className={iRecord ? "fill-rose-400 text-rose-400" : ""} /> {iRecord ? "Ferma registrazione" : "Registra"}
              </button>
            )}
            {connected && canPublish && (
              <span className="relative flex" onKeyDown={(e) => e.key === "Escape" && setBoard(false)}>
                <button aria-expanded={board} onClick={() => (preloadBoardSounds(), setBoard((v) => !v))} className="flex items-center gap-2 rounded-full glass-button px-4 py-2 text-sm">
                  <Music size={16} /> Suoni
                </button>
                {board && (
                  <span ref={onScreen} className="anim-pop glass-raised absolute bottom-full left-0 z-30 mb-2 grid max-h-64 w-72 grid-cols-2 gap-1 overflow-y-auto rounded-xl bg-slab/95! p-2">
                    {BOARD_SOUNDS.map((s) => (
                      <button key={s.id} onClick={() => void playSound(`builtin:${s.id}`)} className="flex items-center gap-2 truncate rounded-lg glass-button px-2 py-1.5 text-xs">
                        <span className="text-cyan"><SoundIcon id={s.id} size={16} /></span> {s.name}
                      </button>
                    ))}
                    {assetsFor("sound").length > 0 && <span className="col-span-2 mt-1 text-[0.6875rem] text-zinc-400">Di questo server</span>}
                    {assetsFor("sound").map((s) => (
                      <button key={s.id} onClick={() => void playSound(s.url)} className="flex items-center gap-2 truncate rounded-lg glass-button px-2 py-1.5 text-xs"><Music size={14} className="shrink-0 text-violet" /> {s.name}</button>
                    ))}
                  </span>
                )}
              </span>
            )}
            {connected && canPublish && canShare && !sharing && (
              <select
                value={shareQuality}
                aria-label="Qualità della condivisione"
                onChange={(e) => useApp.setState({ shareQuality: e.target.value as keyof typeof SHARE })}
                className="rounded-full bg-white/10 px-2 text-xs"
              >
                {Object.entries(SHARE).map(([key, q]) => (
                  <option key={key} value={key} className="bg-slab">{q.label}</option>
                ))}
              </select>
            )}
            {connected && canPublish && canShare && (
              <button onClick={() => void toggleShare()} className="flex items-center gap-2 rounded-full glass-button px-4 py-2 text-sm">
                {sharing ? <MonitorOff size={16} /> : <MonitorUp size={16} />}
                {sharing ? "Interrompi" : "Condividi schermo"}
              </button>
            )}
            <button onClick={() => void leave()} className="flex items-center gap-2 rounded-full glass-button-danger px-4 py-2 text-sm">
              <PhoneOff size={16} /> Disconnetti
            </button>
          </>
        ) : (
          <button onClick={() => void join(channel.id)} className="rounded-full glass-button-accent px-5 py-2 text-sm">
            Entra nel canale
          </button>
        )}
      </div>
    </main>
  );
}
