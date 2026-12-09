import { useCallback, useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import {
  type ApiKey, backupE2e, createApiKey, type Device, deleteApiKey, disableE2e, disableMfa, enableE2e, exportMyData, finishEnroll, forgetDevice, importE2e,
  listApiKeys, listDevices, mfaFactor, myKeys, signOutOthers, startEnroll, verifyLoginCode,
} from "../stores/security";
import { field, primary } from "./AuthScreen";
import { PrismLogo } from "./PrismLogo";

const small = "rounded-xl glass-button px-3 py-1.5 text-xs font-medium disabled:opacity-50";
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const when = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const API_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/api`;

/** Dopo la password, se la 2FA è attiva: il codice dell'app di autenticazione. */
export function MfaScreen() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="grid flex-1 place-items-center overflow-y-auto p-6">
      <form
        className="glass w-80 space-y-3 rounded-2xl p-6"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          verifyLoginCode(code).then(() => setBusy(false), (x) => { setError(msg(x)); setBusy(false); });
        }}
      >
        <div className="flex flex-col items-center gap-2">
          <PrismLogo size={56} />
          <h1 className="font-display text-lg font-semibold">Verifica in due passaggi</h1>
          <p className="text-center text-xs text-zinc-400">Scrivi il codice a 6 cifre della tua app di autenticazione.</p>
        </div>
        <input autoFocus required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Codice" aria-label="Codice" className={field} />
        {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
        <button disabled={busy} className={primary}>Verifica</button>
        <button type="button" className="w-full text-xs text-zinc-400 underline" onClick={() => void supabase.auth.signOut()}>Esci dall’account</button>
      </form>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 border-b border-white/10 pb-4">
      <h3 className="font-display text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function TwoFactor() {
  const [factor, setFactor] = useState<string | null | undefined>(undefined);
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const reload = useCallback(() => mfaFactor().then((f) => setFactor(f?.status === "verified" ? f.id : null), () => setFactor(null)), []);
  useEffect(() => void reload(), [reload]);
  const run = (op: () => Promise<unknown>) => op().then(() => setError(""), (e) => setError(msg(e)));
  return (
    <Section title="Verifica in due passaggi">
      {factor === undefined ? null : factor ? (
        <>
          <p className="text-xs text-emerald-400">Attiva: a ogni accesso serve il codice dell’app.</p>
          <button className={`${small} text-rose-300`} onClick={() => void run(async () => { await disableMfa(factor); await reload(); })}>Disattiva</button>
        </>
      ) : enroll ? (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { await finishEnroll(enroll.id, code); setEnroll(null); setCode(""); await reload(); }); }}>
          <p className="text-xs text-zinc-400">Inquadra il codice con un’app di autenticazione (Google Authenticator, Aegis, 1Password…) oppure scrivi la chiave a mano.</p>
          <img src={enroll.qr} alt="Codice QR per l’app di autenticazione" className="size-36 rounded-lg bg-white p-1" />
          <code className="block text-xs break-all select-text">{enroll.secret}</code>
          <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Codice a 6 cifre" aria-label="Codice a 6 cifre" className={field} />
          <button className={primary}>Attiva</button>
        </form>
      ) : (
        <>
          <p className="text-xs text-zinc-400">Oltre alla password serve un codice dalla tua app: una password rubata non basta per leggere o scrivere messaggi.</p>
          <button className={small} onClick={() => void run(async () => setEnroll(await startEnroll()))}>Attiva la verifica</button>
        </>
      )}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </Section>
  );
}

function Devices() {
  const [list, setList] = useState<Device[]>([]);
  const [error, setError] = useState("");
  const reload = useCallback(() => listDevices().then(setList, (e) => setError(msg(e))), []);
  useEffect(() => void reload(), [reload]);
  const run = (op: () => Promise<unknown>) => op().then(() => { setError(""); return reload(); }, (e) => setError(msg(e)));
  return (
    <Section title="Dispositivi">
      {list.map((d) => (
        <p key={d.id} className="flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 truncate">{d.label}{d.current && <span className="text-emerald-400"> · questo</span>}<span className="block text-xs text-zinc-500">{when.format(new Date(d.lastSeen))}</span></span>
          {!d.current && <button className={small} onClick={() => void run(() => forgetDevice(d.id))}>Togli</button>}
        </p>
      ))}
      <button className={`${small} text-rose-300`} onClick={() => void run(signOutOthers)}>Esci da tutti gli altri dispositivi</button>
      <p className="text-[0.6875rem] text-zinc-500">"Esci" chiude le sessioni degli altri dispositivi: dovranno accedere di nuovo.</p>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </Section>
  );
}

function Encryption() {
  const [has, setHas] = useState(!!myKeys());
  const [paste, setPaste] = useState("");
  const [shown, setShown] = useState("");
  const [error, setError] = useState("");
  const run = (op: () => Promise<unknown>) => op().then(() => { setError(""); setHas(!!myKeys()); }, (e) => setError(msg(e)));
  return (
    <Section title="Messaggi privati cifrati">
      <p className="text-xs text-zinc-400">Facoltativi, conversazione per conversazione (il lucchetto in alto in un privato). Solo voi due leggete il testo, nemmeno il server. Gli allegati non sono cifrati e non si cerca dentro i messaggi cifrati.</p>
      {has ? (
        <>
          <p className="text-xs text-emerald-400">Cifratura attiva su questo dispositivo.</p>
          <button className={small} onClick={() => setShown(shown ? "" : backupE2e())}>{shown ? "Nascondi la chiave" : "Mostra la chiave di backup"}</button>
          {shown && <code className="block rounded-lg bg-black/40 p-2 text-[0.6875rem] break-all select-text">{shown}</code>}
          <p className="text-[0.6875rem] text-amber-300">Conserva la chiave: senza, i messaggi cifrati non si leggono più (neppure su un altro dispositivo) e nessuno può recuperarli.</p>
          <button className={`${small} text-rose-300`} onClick={() => { disableE2e(); setHas(false); setShown(""); }}>Togli la chiave da questo dispositivo</button>
        </>
      ) : (
        <>
          <button className={small} onClick={() => void run(enableE2e)}>Attiva la cifratura</button>
          <input value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Oppure incolla la chiave di backup" aria-label="Chiave di backup" className={field} />
          <button className={small} disabled={!paste.trim()} onClick={() => void run(async () => { await importE2e(paste); setPaste(""); })}>Importa la chiave</button>
        </>
      )}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </Section>
  );
}

function ApiKeys() {
  const [list, setList] = useState<ApiKey[]>([]);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState("");
  const [error, setError] = useState("");
  const reload = useCallback(() => listApiKeys().then(setList, (e) => setError(msg(e))), []);
  useEffect(() => void reload(), [reload]);
  const run = (op: () => Promise<unknown>) => op().then(() => { setError(""); return reload(); }, (e) => setError(msg(e)));
  return (
    <Section title="Chiavi API (bot e programmi tuoi)">
      <p className="text-xs text-zinc-400">Un programma con la tua chiave legge e scrive messaggi come te (con l’etichetta "bot"), con gli stessi permessi e limiti. Trattala come una password.</p>
      {list.map((k) => (
        <p key={k.id} className="flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 truncate">{k.name}<span className="block text-xs text-zinc-500">{k.last_used ? `usata ${when.format(new Date(k.last_used))}` : "mai usata"}</span></span>
          <button className={`${small} text-rose-300`} onClick={() => void run(() => deleteApiKey(k.id))}>Elimina</button>
        </p>
      ))}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { setFresh(await createApiKey(name)); setName(""); }); }}>
        <input required maxLength={32} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome della chiave" aria-label="Nome della chiave" className={field} />
        <button className={small}>Crea</button>
      </form>
      {fresh && (
        <div className="space-y-1 rounded-lg bg-black/40 p-2">
          <p className="text-xs text-amber-300">Copiala adesso: non si vedrà più.</p>
          <code className="block text-[0.6875rem] break-all select-text">{fresh}</code>
          <button className={small} onClick={() => void navigator.clipboard.writeText(fresh)}>Copia</button>
        </div>
      )}
      <details className="text-xs text-zinc-400">
        <summary className="cursor-pointer">Come si usa</summary>
        <pre className="mt-1 overflow-x-auto rounded bg-black/40 p-2 text-[0.6875rem] select-text">{`curl -X POST ${API_URL} \\
  -H "Authorization: Bearer prism_…" \\
  -d '{"action":"send","channelId":"<id canale>","content":"ciao"}'
# azioni: me · send · messages (limit)`}</pre>
      </details>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </Section>
  );
}

function MyData() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Section title="I tuoi dati">
      <p className="text-xs text-zinc-400">Scarica un file con profilo, messaggi, privati, amici e segnalibri.</p>
      <button disabled={busy} className={small} onClick={() => { setBusy(true); exportMyData().then(() => setError(""), (e) => setError(msg(e))).finally(() => setBusy(false)); }}>{busy ? "Preparo il file…" : "Scarica i miei dati"}</button>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </Section>
  );
}

export function SecuritySettings() {
  return (
    <div className="space-y-4">
      <TwoFactor />
      <Devices />
      <Encryption />
      <ApiKeys />
      <MyData />
    </div>
  );
}
