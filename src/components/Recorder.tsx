import { Mic, SendHorizontal, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { clock, voiceName, waveOf } from "../services/alerts";
import { useApp } from "../stores/app";
import { useMessages } from "../stores/messages";
import { IconButton } from "./IconButton";

/** Messaggio vocale: un clic registra, poi si invia o si annulla. */
export function Recorder({ onSend }: { onSend: (file: File) => void }) {
  const [seconds, setSeconds] = useState<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const starting = useRef(false);
  const alive = useRef(true);
  // Chi invia deve vedere la risposta scelta anche dopo l'inizio della registrazione.
  const latest = useRef(onSend);
  latest.current = onSend;

  const stop = (send: boolean) => {
    const r = recorder.current;
    if (!r) return;
    recorder.current = null;
    if (!send) r.onstop = null;
    r.stop();
    r.stream.getTracks().forEach((t) => t.stop());
    setSeconds(null);
  };

  // Cambiando canale la registrazione si butta e il microfono si spegne.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop(false);
    };
  }, []);

  const start = async () => {
    if (starting.current) return;
    starting.current = true;
    try {
      const { micId } = useApp.getState();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: micId ? { deviceId: micId } : true });
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop());
      const r = new MediaRecorder(stream, { mimeType: "audio/webm", audioBitsPerSecond: 32_000 });
      const chunks: Blob[] = [];
      const began = Date.now();
      // Si misura il volume ogni 0,1 s: ne esce la forma d'onda mostrata nel lettore.
      const levels: number[] = [];
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const meter = setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        levels.push(Math.max(...samples.map((v) => Math.abs(v - 128))) / 128);
      }, 100);
      // Anche se il vocale viene annullato (onstop azzerato) lo strumento si spegne.
      r.addEventListener("stop", () => {
        clearInterval(meter);
        void context.close();
      });
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        const name = voiceName((Date.now() - began) / 1000, waveOf(levels));
        latest.current(new File(chunks, name, { type: "audio/webm" }));
      };
      r.start();
      recorder.current = r;
      setSeconds(0);
    } catch {
      useMessages.setState({ error: "Microfono non disponibile: controlla i permessi di Windows." });
    } finally {
      starting.current = false;
    }
  };

  const recording = seconds !== null;
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setSeconds((s) => (s === null ? s : s + 1)), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  if (!recording)
    return <IconButton label="Registra un vocale" onClick={() => void start()}><Mic size={17} /></IconButton>;
  return (
    <span className="flex items-center gap-1" role="status">
      <span className="size-2 animate-pulse rounded-full bg-rose-500" />
      <span className="mr-1 text-xs tabular-nums">{clock(seconds)}</span>
      <IconButton label="Annulla vocale" onClick={() => stop(false)}><Trash2 size={16} /></IconButton>
      <IconButton label="Invia vocale" onClick={() => stop(true)}><SendHorizontal size={17} /></IconButton>
    </span>
  );
}
