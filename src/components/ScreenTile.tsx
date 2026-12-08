import type { VideoTrack } from "livekit-client";
import { useEffect, useRef, useState } from "react";

/** Riquadro di uno schermo condiviso: un clic lo porta a tutta finestra e ritorno. */
export function ScreenTile({ track, name, mirror }: { track: VideoTrack; name: string; mirror?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [big, setBig] = useState(false);
  useEffect(() => {
    const el = video.current!;
    track.attach(el);
    return () => void track.detach(el);
  }, [track]);
  useEffect(() => {
    if (!big) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [big]);
  return (
    <button
      type="button"
      onClick={() => setBig((v) => !v)}
      aria-label={`${big ? "Riduci" : "Ingrandisci"} il video di ${name}`}
      className={
        big ? "fixed inset-0 z-50 grid place-items-center bg-black/90 p-6" : "glass relative w-full max-w-xl overflow-hidden rounded-2xl"
      }
    >
      <video ref={video} muted autoPlay playsInline className={`${big ? "h-full w-full object-contain" : "aspect-video w-full object-contain"} ${mirror ? "-scale-x-100" : ""}`} />
      <span className="glass-raised absolute bottom-2 left-2 rounded-lg px-2 py-1 text-xs">{name}</span>
    </button>
  );
}
