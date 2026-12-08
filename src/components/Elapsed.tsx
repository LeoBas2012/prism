import { useEffect, useState } from "react";
import { duration } from "../services/time";
import { useVoice } from "../stores/voice";

/** Da quanto sono in chiamata. */
export function Elapsed({ className = "" }: { className?: string }) {
  const since = useVoice((s) => s.since);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return since ? <span aria-label="Durata della chiamata" className={`tabular-nums ${className}`}>{duration(now - since)}</span> : null;
}
