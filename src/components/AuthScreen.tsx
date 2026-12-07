import { motion } from "framer-motion";
import { Eye, EyeOff } from "lucide-react";
import { type FormEvent, useState } from "react";
import { supabase } from "../services/supabase";
import { useApp } from "../stores/app";
import { COLORS, joinServer } from "../stores/data";
import { PrismLogo } from "./PrismLogo";
import { Recovery } from "./Recovery";

export const field = "w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-violet";
export const primary = "w-full rounded-lg bg-indigo py-2 text-sm font-semibold hover:bg-violet disabled:opacity-50";

const messages: Record<string, string> = {
  invalid_credentials: "Email o password non corretti.",
  user_already_exists: "Esiste già un account con questa email: usa Accedi.",
};

export function AuthScreen() {
  const [signup, setSignup] = useState(false);
  const [color, setColor] = useState(COLORS[0]!);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [notice, setNotice] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setBusy(true);
    setError("");
    const code = String(form.get("invite") ?? "").trim();
    if (signup) {
      const { data: valid } = await supabase.rpc("check_invite", { code });
      if (valid === false) {
        setBusy(false);
        return setError("Codice invito non valido: chiedine uno a chi ti ha invitato.");
      }
    }
    const { error } = signup
      ? await supabase.auth.signUp({ email, password, options: { data: { username: String(form.get("username")).trim(), color, invite_code: code } } })
      : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    // Appena registrato si è già nel server di chi ha dato il codice.
    if (!error && signup && code) await joinServer(code).then(useApp.getState().selectServer, () => {});
    // Il database rifiuta un username già preso con un errore generico.
    if (error) setError(messages[error.code ?? ""] ?? (error.message.includes("Database error") ? "Username già in uso, scegline un altro." : error.message));
  };

  if (forgot)
    return (
      <main className="grid flex-1 place-items-center overflow-y-auto p-6">
        <div className="glass w-80 space-y-3 rounded-2xl p-6">
          <div className="flex flex-col items-center gap-2">
            <PrismLogo size={56} />
            <h1 className="font-display text-lg font-semibold">Ripristina password</h1>
          </div>
          <Recovery onDone={(text) => { setNotice(text); setError(""); setForgot(false); }} />
        </div>
      </main>
    );

  return (
    <main className="grid flex-1 place-items-center overflow-y-auto p-6">
      <motion.form initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} onSubmit={submit} className="glass w-80 space-y-3 rounded-2xl p-6">
        <div className="flex flex-col items-center gap-2 pb-2">
          <PrismLogo size={56} />
          <h1 className="font-display text-lg font-semibold">{signup ? "Crea il tuo account" : "Bentornato su Prism"}</h1>
        </div>
        {signup && <input name="invite" maxLength={20} autoFocus placeholder="Codice invito" aria-label="Codice invito" className={field} />}
        {signup && <input name="username" required minLength={2} maxLength={32} placeholder="Username" aria-label="Username" className={field} />}
        <input name="email" type="email" required placeholder="Email" aria-label="Email" className={field} />
        <div className="relative">
          <input name="password" type={visible ? "text" : "password"} required minLength={6} placeholder="Password" aria-label="Password" className={`${field} pr-10`} />
          <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Nascondi password" : "Mostra password"} aria-pressed={visible} className="absolute inset-y-0 right-0 px-3 text-zinc-400 hover:text-white">
            {visible ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        {signup && (
          <div className="flex justify-between" role="radiogroup" aria-label="Colore avatar">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={c === color}
                aria-label={c}
                onClick={() => setColor(c)}
                className={`size-7 rounded-full ${c === color ? "ring-2 ring-white ring-offset-2 ring-offset-slab" : ""}`}
                style={{ background: c }}
              />
            ))}
          </div>
        )}
        {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
        {notice && <p role="status" className="text-xs text-emerald-400">{notice}</p>}
        <button disabled={busy} className={primary}>{signup ? "Registrati" : "Accedi"}</button>
        {!signup && (
          <button type="button" onClick={() => setForgot(true)} className="w-full text-xs text-cyan hover:text-white">
            Password dimenticata?
          </button>
        )}
        <button type="button" onClick={() => setSignup(!signup)} className="w-full text-xs text-zinc-400 hover:text-white">
          {signup ? "Hai già un account? Accedi" : "Non hai un account? Registrati"}
        </button>
      </motion.form>
    </main>
  );
}
