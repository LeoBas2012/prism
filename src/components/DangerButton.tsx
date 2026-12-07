import { useState } from "react";

/** Azione irreversibile: richiede un secondo clic e mostra l'eventuale errore. */
export function DangerButton({ label, confirm, action }: { label: string; confirm: string; action: () => Promise<void> }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const click = async () => {
    if (!armed) return setArmed(true);
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
    setArmed(false);
  };
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => void click()}
        className={`mt-2 w-full rounded-lg border border-rose-500/50 py-2 text-sm font-semibold disabled:opacity-50 ${
          armed ? "bg-rose-600 text-white" : "text-rose-400 hover:bg-rose-500/15"
        }`}
      >
        {armed ? confirm : label}
      </button>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </>
  );
}
