import { createClient } from "@supabase/supabase-js";
import { type FormEvent, useState } from "react";
import { supabase } from "../services/supabase";
import { field, primary } from "./AuthScreen";

// Client separato e senza sessione salvata: verificare il codice non deve far entrare nell'app a metà ripristino.
const recovery = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, storageKey: "prism-recovery" },
});

/** Chi riceve il codice via email dimostra di possedere l'account. */
export function Recovery({ onDone }: { onDone: (notice: string) => void }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (!sent) {
        // La risposta è identica che l'account esista o no.
        const { error } = await supabase.auth.resetPasswordForEmail(email);
        if (error) throw error;
        setSent(true);
        return;
      }
      // Il codice vale una volta sola: se poi la password è rifiutata, non va riverificato.
      if (!verified) {
        const { error } = await recovery.auth.verifyOtp({ email, token: String(form.get("code")).trim(), type: "recovery" });
        if (error) throw new Error("Codice errato o scaduto.");
        setVerified(true);
      }
      const { error } = await recovery.auth.updateUser({ password: String(form.get("password")) });
      if (error) throw error;
      // Chiude tutte le sessioni, comprese eventuali non tue.
      await recovery.auth.signOut({ scope: "global" });
      onDone("Password aggiornata: ora accedi.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-center text-sm text-zinc-400">
        {sent ? `Se esiste un account per ${email}, è in arrivo un codice.` : "Ti mandiamo un codice via email."}
      </p>
      {!sent ? (
        <input key="email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" aria-label="Email" className={field} />
      ) : (
        <>
          <input key="code" name="code" required autoFocus inputMode="numeric" autoComplete="one-time-code" placeholder="Codice" aria-label="Codice" className={field} />
          <input name="password" type="password" required minLength={6} autoComplete="new-password" placeholder="Nuova password" aria-label="Nuova password" className={field} />
        </>
      )}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <button disabled={busy} className={primary}>{sent ? "Cambia password" : "Invia codice"}</button>
      <button type="button" onClick={() => onDone("")} className="w-full text-xs text-zinc-400 hover:text-white">
        Torna all’accesso
      </button>
    </form>
  );
}
