import { useCallback, useEffect, useState } from "react";
import { can } from "../services/roles";
import { must, supabase } from "../services/supabase";
import { useData } from "../stores/data";
import { resolveReport, setQuarantine, unbanMember } from "../stores/manage";
import type { Server } from "../types";
import { AiCheck } from "./AiTools";
import { Modal } from "./Dialogs";

interface Report { id: string; reported_id: string | null; reporter_id: string; content: string; reason: string; created_at: string; resolved_at: string | null }
interface Entry { id: number; actor_id: string | null; target_id: string | null; target_name: string; action: string; detail: string; created_at: string }
interface Ban { user_id: string; username: string; reason: string; created_at: string }

const WHAT: Record<string, string> = {
  kick: "ha espulso",
  ban: "ha bandito",
  unban: "ha riammesso",
  timeout: "ha silenziato",
  untimeout: "ha tolto il silenzio a",
  approve: "ha approvato",
  slowmode: "ha cambiato la modalità lenta",
  quarantine: "ha cambiato la quarantena",
  delete_message: "ha eliminato un messaggio di",
  delete_channel: "ha eliminato il canale",
  report_removed: "ha eliminato un messaggio segnalato di",
  report_closed: "ha chiuso una segnalazione su",
};

const when = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const tab = "rounded-lg px-2.5 py-1 text-xs";
const small = "rounded-xl glass-button px-3 py-1.5 text-xs font-medium disabled:opacity-50";

export function ModerationDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const { me, users } = useData();
  const name = (id: string | null) => (id ? users[id]?.name ?? "un utente" : "Prism");
  const owner = server.ownerId === me.id;
  const tabs = [
    can(server, me.id, "canDelete") && "reports",
    can(server, me.id, "canViewLog") && "log",
    can(server, me.id, "canBan") && "bans",
    owner && "quarantine",
    can(server, me.id, "canDelete") && "ai",
  ].filter(Boolean) as ("reports" | "log" | "bans" | "quarantine" | "ai")[];
  const [current, setCurrent] = useState(tabs[0]);
  const [reports, setReports] = useState<Report[]>([]);
  const [log, setLog] = useState<Entry[]>([]);
  const [bans, setBans] = useState<Ban[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const sid = server.id;
      const [r, l, b] = await Promise.all([
        tabs.includes("reports") ? must(supabase.from("reports").select("id, reported_id, reporter_id, content, reason, created_at, resolved_at").eq("server_id", sid).is("resolved_at", null).order("created_at", { ascending: false }).limit(50)) : [],
        tabs.includes("log") ? must(supabase.from("mod_log").select("id, actor_id, target_id, target_name, action, detail, created_at").eq("server_id", sid).order("created_at", { ascending: false }).limit(100)) : [],
        tabs.includes("bans") ? must(supabase.from("server_bans").select("user_id, username, reason, created_at").eq("server_id", sid).order("created_at", { ascending: false })) : [],
      ]);
      setReports(r as Report[]);
      setLog(l as Entry[]);
      setBans(b as Ban[]);
    } catch (e) {
      setError(String(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server.id]);
  useEffect(() => void load(), [load]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  const names: Record<string, string> = { reports: "Segnalazioni", log: "Registro", bans: "Bannati", quarantine: "Quarantena", ai: "Controllo IA" };
  return (
    <Modal title={`Moderazione di ${server.name}`} onClose={onClose}>
      <div role="tablist" className="flex flex-wrap gap-1">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={t === current} onClick={() => setCurrent(t)} className={`${tab} ${t === current ? "bg-white/15" : "text-zinc-400 hover:bg-white/10"}`}>
            {names[t]}{t === "reports" && reports.length > 0 ? ` (${reports.length})` : ""}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <div className="max-h-80 space-y-2 overflow-y-auto">
        {current === "reports" && (
          reports.length === 0 ? <p className="text-sm text-zinc-400">Nessuna segnalazione aperta.</p> : reports.map((r) => (
            <div key={r.id} className="rounded-xl border border-white/10 p-2 text-sm">
              <p className="text-xs text-zinc-400">{name(r.reported_id)} · segnalato da {name(r.reporter_id)} · {when.format(new Date(r.created_at))}</p>
              <p className="mt-1 break-words whitespace-pre-wrap">{r.content}</p>
              {r.reason && <p className="mt-1 text-xs text-amber-300">Motivo: {r.reason}</p>}
              <span className="mt-2 flex gap-2">
                <button disabled={busy} onClick={() => void run(() => resolveReport(r.id, true))} className={`${small} text-rose-300`}>Elimina il messaggio</button>
                <button disabled={busy} onClick={() => void run(() => resolveReport(r.id, false))} className={small}>Chiudi</button>
              </span>
            </div>
          ))
        )}
        {current === "log" && (
          log.length === 0 ? <p className="text-sm text-zinc-400">Ancora niente.</p> : (
            <ul className="space-y-1.5 text-xs">
              {log.map((e) => (
                <li key={e.id}>
                  <span className="text-zinc-500">{when.format(new Date(e.created_at))}</span> {name(e.actor_id)} {WHAT[e.action] ?? e.action}
                  {e.target_id ? ` ${e.target_name || name(e.target_id)}` : ""}
                  {e.detail && <span className="block truncate text-zinc-400">{e.detail}</span>}
                </li>
              ))}
            </ul>
          )
        )}
        {current === "bans" && (
          bans.length === 0 ? <p className="text-sm text-zinc-400">Nessun bandito.</p> : bans.map((b) => (
            <div key={b.user_id} className="flex items-center gap-2 rounded-xl border border-white/10 p-2 text-sm">
              <span className="min-w-0 flex-1">
                {b.username || name(b.user_id)}
                {b.reason && <span className="block truncate text-xs text-zinc-400">{b.reason}</span>}
              </span>
              <button disabled={busy} onClick={() => void run(() => unbanMember(server.id, b.user_id))} className={small}>Riammetti</button>
            </div>
          ))
        )}
        {current === "ai" && <AiCheck server={server} />}
        {current === "quarantine" && (
          <div className="space-y-2 text-sm">
            <p className="text-xs text-zinc-400">Chi ha un account più giovane di queste ore può leggere ma non scrivere, finché non passa il tempo o un moderatore lo approva dalla sua scheda. Proprietario e moderatori sono esenti.</p>
            <select
              aria-label="Ore di quarantena"
              value={server.quarantineHours}
              disabled={busy}
              onChange={(e) => void run(() => setQuarantine(server.id, Number(e.target.value)))}
              className="w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm outline-none focus:border-violet"
            >
              {[0, 1, 6, 12, 24, 48, 72].map((h) => (
                <option key={h} value={h} className="bg-slab">{h === 0 ? "Nessuna" : `${h} ${h === 1 ? "ora" : "ore"}`}</option>
              ))}
            </select>
          </div>
        )}
      </div>
    </Modal>
  );
}
