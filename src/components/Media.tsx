import { Check, Download, Pause, Play } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { clock, voiceSeconds, wave } from "../services/alerts";
import { download } from "../services/files";
import { useMessages } from "../stores/messages";

/** La finestra senza cornice non mostra i download di Windows: la conferma la diamo noi. */
export function SaveButton({ url, name, label }: { url: string; name: string; label?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const save = async () => {
    setState("busy");
    try {
      await download(url, name);
      setState("saved");
      setTimeout(() => setState("idle"), 3000);
    } catch (e) {
      setState("idle");
      useMessages.setState({ error: String(e) });
    }
  };
  const text = state === "saved" ? "Salvato in Download" : label;
  return (
    <button
      aria-label={`Scarica ${name}`}
      title="Scarica"
      disabled={state !== "idle"}
      onClick={() => void save()}
      className="inline-flex items-center gap-2 rounded-lg p-1.5 text-sm text-cyan hover:bg-white/10"
    >
      {state === "saved" ? <Check size={16} className="text-emerald-400" /> : <Download size={16} />}
      {text && <span>{text}</span>}
    </button>
  );
}

const SPEEDS = [1, 1.5, 2];

export function AudioPlayer({ url, name }: { url: string; name: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [speed, setSpeed] = useState(1);
  const recorded = voiceSeconds(name);
  // Le registrazioni webm non dichiarano la durata: per i vocali sta nel nome del file.
  const [length, setLength] = useState(recorded ?? 0);
  const bars = useMemo(() => wave(name), [name]);
  const progress = length ? at / length : 0;
  return (
    <span className="glass-raised my-1 flex w-80 max-w-full items-center gap-3 rounded-2xl px-3 py-2">
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        onPlay={(e) => {
          // Un audio alla volta.
          document.querySelectorAll<HTMLMediaElement>("audio[data-player], video").forEach((m) => m !== e.currentTarget && m.pause());
          setPlaying(true);
        }}
        data-player=""
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onDurationChange={(e) => Number.isFinite(e.currentTarget.duration) && setLength(e.currentTarget.duration)}
        onError={() => useMessages.setState({ error: "Impossibile riprodurre l'audio" })}
      />
      <button
        aria-label={playing ? "Pausa" : "Ascolta"}
        onClick={() => (playing ? audio.current!.pause() : void audio.current!.play().catch(() => {}))}
        className="grid size-10 shrink-0 place-items-center rounded-full glass-button-accent"
      >
        {playing ? <Pause size={17} /> : <Play size={17} />}
      </button>
      <span className="min-w-0 flex-1">
        {recorded === null && <span className="block truncate text-xs text-zinc-400">{name}</span>}
        <span className="relative block h-8">
          <span aria-hidden className="absolute inset-0 flex items-center gap-[2px]">
            {bars.map((h, i) => (
              <span key={i} style={{ height: `${h * 100}%` }} className={`flex-1 rounded-full transition-colors ${i / bars.length < progress ? "bg-violet" : "bg-white/25"}`} />
            ))}
          </span>
          {/* Il cursore vero sta sopra le barre, invisibile: tastiera e dito funzionano come prima. */}
          <input
            type="range"
            min={0}
            max={length || 1}
            step={0.1}
            value={Math.min(at, length || 1)}
            aria-label="Posizione"
            onChange={(e) => {
              audio.current!.currentTime = Number(e.target.value);
              setAt(Number(e.target.value));
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </span>
        <span className="text-[0.6875rem] text-zinc-400 tabular-nums">{clock(playing || at > 0 ? at : length)} / {clock(length)}</span>
      </span>
      <button
        aria-label={`Velocità ${speed}×`}
        title="Velocità"
        onClick={() => {
          const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
          audio.current!.playbackRate = next;
          setSpeed(next);
        }}
        className="rounded-full glass-button px-2 py-0.5 text-xs tabular-nums"
      >
        {speed}×
      </button>
      <SaveButton url={url} name={name} />
    </span>
  );
}

export function VideoPlayer({ url, name }: { url: string; name: string }) {
  return (
    <span className="my-1 flex flex-col items-start">
      <video src={url} controls controlsList="nodownload" preload="metadata" className="max-h-80 max-w-full rounded-xl border border-white/10" />
      <SaveButton url={url} name={name} label={name} />
    </span>
  );
}
