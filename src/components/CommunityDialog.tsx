import { useCallback, useEffect, useState } from "react";
import { createFromTemplate, deleteTemplate, followChannel, listAnnouncements, listFollows, listTemplates, listWelcome, makeTemplate, saveWelcome, setInviteCode, setLevels, setPublic, unfollowChannel, type Announcement, type Template } from "../stores/community";
import type { Server } from "../types";
import { field, primary } from "./AuthScreen";
import { Modal } from "./Dialogs";

const small = "rounded-xl glass-button px-3 py-1.5 text-xs font-medium disabled:opacity-50";
const tabBtn = "rounded-lg px-2.5 py-1 text-xs";
const TABS = { public: "Pubblico", welcome: "Benvenuto", follow: "Annunci", template: "Modello" } as const;
type Tab = keyof typeof TABS;
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface Draft { question: string; answers: { label: string; role_id: string | null }[] }

export function CommunityDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("public");
  const [error, setError] = useState("");
  const run = async (op: () => Promise<unknown>) => {
    setError("");
    try { await op(); } catch (e) { setError(msg(e)); }
  };
  return (
    <Modal title={`Community di ${server.name}`} onClose={onClose} className="w-96 space-y-3 p-5">
      <div role="tablist" className="flex flex-wrap gap-1">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)} className={`${tabBtn} ${t === tab ? "bg-white/15" : "text-zinc-400 hover:bg-white/10"}`}>{TABS[t]}</button>
        ))}
      </div>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <div className="max-h-96 space-y-3 overflow-y-auto">
        {tab === "public" && <PublicTab server={server} run={run} />}
        {tab === "welcome" && <WelcomeTab server={server} run={run} />}
        {tab === "follow" && <FollowTab server={server} run={run} />}
        {tab === "template" && <TemplateTab server={server} run={run} />}
      </div>
    </Modal>
  );
}

type Run = (op: () => Promise<unknown>) => Promise<void>;

function PublicTab({ server, run }: { server: Server; run: Run }) {
  const [about, setAbout] = useState(server.description);
  const [code, setCode] = useState(server.inviteCode);
  return (
    <>
      <label className="block text-sm">
        Descrizione per l’elenco pubblico
        <textarea value={about} maxLength={200} onChange={(e) => setAbout(e.target.value)} className={`${field} mt-1 h-16 resize-none`} />
      </label>
      <button className={primary} onClick={() => void run(() => setPublic(server.id, !server.isPublic, about))}>
        {server.isPublic ? "Togli dall’elenco pubblico" : "Pubblica nell’elenco"}
      </button>
      <p className="text-xs text-zinc-400">{server.isPublic ? "Chiunque può trovare il server ed entrare. I canali community si possono far seguire ad altri server." : "Ora il server si raggiunge solo con il codice invito."}</p>
      <hr className="border-white/10" />
      <label className="block text-sm">
        Indirizzo d’invito
        <input value={code} maxLength={32} onChange={(e) => setCode(e.target.value)} className={`${field} mt-1`} />
      </label>
      <button className={small} onClick={() => void run(() => setInviteCode(server.id, code))}>Salva indirizzo</button>
      <hr className="border-white/10" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={server.levelsEnabled} onChange={(e) => void run(() => setLevels(server.id, e.target.checked))} />
        Livelli e classifica
      </label>
    </>
  );
}

function WelcomeTab({ server, run }: { server: Server; run: Run }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  useEffect(() => void listWelcome(server.id).then((q) => setDrafts(q.map((x) => ({ question: x.question, answers: x.answers.map((a) => ({ label: a.label, role_id: a.role_id })) }))), () => {}), [server.id]);
  const plain = server.roles.filter((r) => !(r.canManageChannels || r.canPin || r.canKick || r.canBan || r.canTimeout || r.canDelete || r.canViewLog));
  const set = (i: number, d: Draft) => setDrafts(drafts.map((x, k) => (k === i ? d : x)));
  return (
    <>
      <p className="text-xs text-zinc-400">Chi entra risponde a queste domande; ogni risposta può dare un ruolo (solo ruoli senza permessi).</p>
      {drafts.map((d, i) => (
        <div key={i} className="space-y-1.5 rounded-xl border border-white/10 p-2">
          <input value={d.question} maxLength={100} onChange={(e) => set(i, { ...d, question: e.target.value })} placeholder="Domanda" aria-label="Domanda" className={field} />
          {d.answers.map((a, j) => (
            <span key={j} className="flex gap-1.5">
              <input value={a.label} maxLength={60} onChange={(e) => set(i, { ...d, answers: d.answers.map((x, k) => (k === j ? { ...x, label: e.target.value } : x)) })} placeholder={`Risposta ${j + 1}`} aria-label={`Risposta ${j + 1}`} className={field} />
              <select value={a.role_id ?? ""} onChange={(e) => set(i, { ...d, answers: d.answers.map((x, k) => (k === j ? { ...x, role_id: e.target.value || null } : x)) })} aria-label={`Ruolo della risposta ${j + 1}`} className={`${field} w-28`}>
                <option value="">Nessun ruolo</option>
                {plain.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </span>
          ))}
          <span className="flex gap-2">
            {d.answers.length < 6 && <button className={small} onClick={() => set(i, { ...d, answers: [...d.answers, { label: "", role_id: null }] })}>Aggiungi risposta</button>}
            <button className={`${small} text-rose-300`} onClick={() => setDrafts(drafts.filter((_, k) => k !== i))}>Togli domanda</button>
          </span>
        </div>
      ))}
      {drafts.length < 5 && <button className={small} onClick={() => setDrafts([...drafts, { question: "", answers: [{ label: "", role_id: null }, { label: "", role_id: null }] }])}>Aggiungi domanda</button>}
      <button className={primary} onClick={() => void run(() => saveWelcome(server.id, drafts))}>Salva</button>
    </>
  );
}

function FollowTab({ server, run }: { server: Server; run: Run }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Announcement[]>([]);
  const [follows, setFollows] = useState<{ source_id: string; target_id: string }[]>([]);
  const [names, setNames] = useState<Announcement[]>([]);
  const targets = server.categories.flatMap((c) => c.channels).filter((c) => c.kind === "text");
  const [target, setTarget] = useState(targets[0]?.id ?? "");
  const reload = useCallback(() => listFollows(server.id).then(setFollows, () => {}), [server.id]);
  useEffect(() => void reload(), [reload]);
  useEffect(() => void listAnnouncements("").then(setNames, () => {}), []);
  useEffect(() => {
    const t = setTimeout(() => void listAnnouncements(q).then(setFound, () => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  const label = (id: string) => { const a = names.find((n) => n.channel_id === id); return a ? `${a.server_name} · ${a.channel_name}` : "Canale di un altro server"; };
  return (
    <>
      <p className="text-xs text-zinc-400">I messaggi dei canali annunci dei server pubblici arrivano copiati nel canale che scegli.</p>
      {follows.map((f) => (
        <p key={f.source_id + f.target_id} className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate">{label(f.source_id)} → {targets.find((t) => t.id === f.target_id)?.name}</span>
          <button className={small} onClick={() => void run(async () => { await unfollowChannel(f.source_id, f.target_id); await reload(); })}>Smetti</button>
        </p>
      ))}
      <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Canale dove ricevere" className={field}>
        {targets.map((t) => <option key={t.id} value={t.id}>Ricevi in {t.name}</option>)}
      </select>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca un canale annunci" aria-label="Cerca un canale annunci" className={field} />
      {found.filter((a) => a.server_id !== server.id).map((a) => (
        <p key={a.channel_id} className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate">{a.server_name} · {a.channel_name}</span>
          <button className={small} disabled={!target} onClick={() => void run(async () => { await followChannel(a.channel_id, target); await reload(); })}>Segui</button>
        </p>
      ))}
    </>
  );
}

function TemplateTab({ server, run }: { server: Server; run: Run }) {
  const [list, setList] = useState<Template[]>([]);
  const [name, setName] = useState(server.name);
  const reload = useCallback(() => listTemplates().then(setList, () => {}), []);
  useEffect(() => void reload(), [reload]);
  return (
    <>
      <p className="text-xs text-zinc-400">Un modello copia canali e ruoli (non i messaggi né i membri). Chi ha il codice crea un server uguale dal +.</p>
      <input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} aria-label="Nome del modello" className={field} />
      <button className={primary} onClick={() => void run(async () => { await makeTemplate(server.id, name); await reload(); })}>Crea modello</button>
      {list.map((t) => (
        <p key={t.code} className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate">{t.name} · <code className="select-text">{t.code}</code></span>
          <span className="flex gap-1.5">
            <button className={small} onClick={() => void navigator.clipboard.writeText(t.code)}>Copia</button>
            <button className={`${small} text-rose-300`} onClick={() => void run(async () => { await deleteTemplate(t.code); await reload(); })}>Elimina</button>
          </span>
        </p>
      ))}
    </>
  );
}

/** Dal +: crea un server dal codice di un modello. */
export function TemplateForm({ onDone }: { onDone: (id: string) => void }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); createFromTemplate(code, name).then(onDone, (x) => setError(msg(x))); }}>
      <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Codice del modello" aria-label="Codice del modello" className={field} />
      <input required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome del nuovo server" aria-label="Nome del server dal modello" className={field} />
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <button className={primary}>Crea dal modello</button>
    </form>
  );
}
