import { Check, Download, Pause, Play } from "lucide-react";
import { useRef, useState } from "react";
import { clock, voiceSeconds } from "../services/alerts";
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
      className="inline-flex items-center gap-2 rounded-lg p-1.5 text-sm text-link hover:bg-white/10"
    >
      {state === "saved" ? <Check size={16} className="text-emerald-400" /> : <Download size={16} />}
      {text && <span>{text}</span>}
    </button>
  );
}

export function AudioPlayer({ url, name }: { url: string; name: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const recorded = voiceSeconds(name);
  // Le registrazioni webm non dichiarano la durata: per i vocali sta nel nome del file.
  const [length, setLength] = useState(recorded ?? 0);
  return (
    <span className="glass-raised my-1 flex w-80 max-w-full items-center gap-2 rounded-2xl px-2 py-1.5">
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
        className="grid size-9 shrink-0 place-items-center rounded-full bg-indigo hover:bg-violet"
      >
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-zinc-400">{recorded === null ? name : "Messaggio vocale"}</span>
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
          className="w-full accent-violet"
        />
      </span>
      <span className="text-xs text-zinc-400 tabular-nums">{clock(playing || at > 0 ? at : length)}</span>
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
