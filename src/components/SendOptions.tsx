import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { cancelScheduled, listScheduled, type Scheduled } from "../stores/chatTools";
import { IconButton } from "./IconButton";

const TTL: [number, string][] = [[0, "Mai"], [60, "1 minuto"], [3600, "1 ora"], [86400, "1 giorno"], [604800, "1 settimana"]];
const when = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const input = "w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs outline-none focus:border-violet";

/** Valore per `<input type="datetime-local">` (ora locale, senza secondi). */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Programmare l'invio, far sparire il messaggio da solo, e vedere i programmati. */
export function SendOptions({ ttl, setTtl, onSchedule }: { ttl: number; setTtl: (seconds: number) => void; onSchedule: (at: Date) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(() => local(new Date(Date.now() + 3_600_000)));
  const [list, setList] = useState<Scheduled[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = () => listScheduled().then(setList, (e) => setError(String(e)));
  useEffect(() => {
    if (open) void reload();
  }, [open]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  return (
    <span className="relative">
      <IconButton label={ttl ? `Si cancella dopo ${TTL.find(([s]) => s === ttl)?.[1]}` : "Programma o fai sparire"} pressed={!!ttl} onClick={() => setOpen((v) => !v)}>
        <Clock size={17} />
      </IconButton>
      {open && (
        <>
          <div className="fixed inset-0" onClick={() => setOpen(false)} />
          <div className="glass-raised absolute right-0 bottom-9 z-30 w-72 space-y-3 rounded-2xl p-3 text-sm">
            <div className="space-y-1.5">
              <p className="font-semibold">Programma l’invio</p>
              <input type="datetime-local" value={at} min={local(new Date())} onChange={(e) => setAt(e.target.value)} aria-label="Quando inviare" className={input} />
              <button
                disabled={busy || !at}
                onClick={() => void run(async () => (await onSchedule(new Date(at)), setOpen(false)))}
                className="w-full rounded-xl glass-button px-3 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                Programma il messaggio scritto
              </button>
            </div>
            <label className="block space-y-1.5">
              <span className="font-semibold">Si cancella dopo</span>
              <select value={ttl} onChange={(e) => setTtl(Number(e.target.value))} className={input}>
                {TTL.map(([seconds, label]) => (
                  <option key={seconds} value={seconds} className="bg-slab">{label}</option>
                ))}
              </select>
              <span className="block text-[0.6875rem] text-zinc-500">Vale per i prossimi messaggi che invii da questa conversazione.</span>
            </label>
            {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
            {list.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold">Programmati ({list.length})</p>
                <ul className="max-h-40 space-y-1.5 overflow-y-auto">
                  {list.map((s) => (
                    <li key={s.id} className="rounded-lg border border-white/10 p-1.5 text-xs">
                      <span className="text-zinc-400">{when.format(new Date(s.sendAt))}{s.recipientId ? " · privato" : ""}</span>
                      <span className="block truncate">{s.content}</span>
                      {s.error && <span className="block text-rose-400">Non inviato: {s.error}</span>}
                      <button disabled={busy} onClick={() => void run(() => cancelScheduled(s.id))} className="text-zinc-400 hover:text-rose-300">Annulla</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </>
      )}
    </span>
  );
}
