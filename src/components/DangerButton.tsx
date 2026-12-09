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
        className={`mt-2 w-full rounded-xl py-2 text-sm font-semibold ${armed ? "glass-button-danger text-white" : "glass-button text-rose-300"}`}
      >
        {armed ? confirm : label}
      </button>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </>
  );
}
