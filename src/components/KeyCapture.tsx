import { useState } from "react";
import { accelerator, keyLabel } from "../services/keys";

/** Pulsante che, premuto, registra la prossima combinazione di tasti. */
export function KeyCapture({ label, value, onChange }: { label: string; value: string; onChange: (key: string) => void }) {
  const [capturing, setCapturing] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setCapturing(true)}
      onBlur={() => setCapturing(false)}
      onKeyDown={(e) => {
        if (!capturing) return;
        e.preventDefault();
        // Esc annulla la cattura senza chiudere le impostazioni.
        e.stopPropagation();
        const key = e.key === "Escape" ? null : accelerator(e.nativeEvent);
        if (key) onChange(key);
        if (key || e.key === "Escape") setCapturing(false);
      }}
      className="mb-2 w-full rounded-lg border border-white/10 bg-black/40 py-1.5 text-xs hover:border-violet"
    >
      {capturing ? "Premi il tasto… (Esc annulla)" : `${label}: ${keyLabel(value)}`}
    </button>
  );
}
