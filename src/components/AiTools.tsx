import { Sparkles } from "lucide-react";
import { useState } from "react";
import { asMember } from "../services/roles";
import { checkChannel, deleteFlagged, drawAvatar, recap, type Flagged } from "../stores/ai";
import { useData } from "../stores/data";
import type { Server } from "../types";
import { field, primary } from "./AuthScreen";
import { IconButton } from "./IconButton";

const small = "rounded-xl glass-button px-3 py-1.5 text-xs font-medium disabled:opacity-50";
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** "Cosa mi sono perso": riassunto dei messaggi non letti del canale. */
export function Recap({ channelId }: { channelId: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState("");
  const ask = () => {
    setOpen(true);
    setText(null);
    setError("");
    recap(channelId).then(setText, (e) => setError(msg(e)));
  };
  return (
    <span className="relative" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <IconButton label="Cosa mi sono perso" onClick={ask}><Sparkles size={16} /></IconButton>
      {open && (
        <>
          <div className="fixed inset-0" onClick={() => setOpen(false)} />
          <div className="absolute top-9 right-0 z-30 max-h-96 w-80 overflow-y-auto rounded-2xl border border-white/10 bg-slab/95 p-3 text-sm shadow-2xl">
            {!text && !error && <p className="text-zinc-400">Gemini sta leggendo…</p>}
            {error && <p role="alert" className="text-rose-400">{error}</p>}
            {text && <p className="break-words whitespace-pre-wrap">{text}</p>}
            <p className="mt-2 text-[0.6875rem] text-zinc-500">Riassunto di Gemini dei messaggi dall’ultima volta che hai letto. Può sbagliare.</p>
          </div>
        </>
      )}
    </span>
  );
}

/** Scheda "Controllo IA" dei moderatori: Gemini suggerisce, una persona decide. */
export function AiCheck({ server }: { server: Server }) {
  const users = useData((s) => s.users);
  const channels = server.categories.flatMap((c) => c.channels).filter((c) => c.kind === "text" || c.kind === "forum");
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [list, setList] = useState<Flagged[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (op: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try { await op(); } catch (e) { setError(msg(e)); }
    setBusy(false);
  };
  return (
    <div className="space-y-2">
      <p className="text-xs text-zinc-400">Gemini guarda gli ultimi 100 messaggi del canale e suggerisce quelli che sembrano contro le regole. Non cancella niente da solo.</p>
      <select value={channelId} onChange={(e) => { setChannelId(e.target.value); setList(null); }} aria-label="Canale da controllare" className={field}>
        {channels.map((c) => <option key={c.id} value={c.id} className="bg-slab">{c.name}</option>)}
      </select>
      <button disabled={busy || !channelId} className={primary} onClick={() => void run(async () => setList(await checkChannel(channelId)))}>{busy ? "Controllo…" : "Controlla"}</button>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      {list?.length === 0 && <p className="text-sm text-zinc-400">Non ho trovato niente di strano.</p>}
      {list?.map((f) => (
        <div key={f.message.id} className="rounded-xl border border-white/10 p-2 text-sm">
          <p className="text-xs text-zinc-400">{asMember(server, users[f.message.authorId] ?? { id: f.message.authorId, name: "Utente", color: "#71717a" }).name}</p>
          <p className="break-words whitespace-pre-wrap">{f.message.content}</p>
          {f.reason && <p className="mt-1 text-xs text-amber-300">{f.reason}</p>}
          <span className="mt-2 flex gap-2">
            <button disabled={busy} className={`${small} text-rose-300`} onClick={() => void run(async () => { await deleteFlagged(f.message.id); setList(list.filter((x) => x !== f)); })}>Elimina il messaggio</button>
            <button disabled={busy} className={small} onClick={() => setList(list.filter((x) => x !== f))}>Ignora</button>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Si descrive l'avatar, Gemini lo disegna: si vede l'anteprima prima di usarlo. */
export function AvatarMaker({ onUse }: { onUse: (file: File) => void }) {
  const [prompt, setPrompt] = useState("");
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const draw = () => {
    setBusy(true);
    setError("");
    drawAvatar(prompt).then(
      (f) => { setFile((old) => { if (old) URL.revokeObjectURL(old.url); return { file: f, url: URL.createObjectURL(f) }; }); setBusy(false); },
      (e) => { setError(msg(e)); setBusy(false); },
    );
  };
  return (
    <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); draw(); }}>
      <span className="flex gap-2">
        <input value={prompt} maxLength={200} onChange={(e) => setPrompt(e.target.value)} placeholder="Una volpe viola con gli occhiali" aria-label="Descrivi il tuo avatar" className={field} />
        <button disabled={busy || prompt.trim().length < 3} className={small}>{busy ? "Disegno…" : "Disegna"}</button>
      </span>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      {file && (
        <span className="flex items-center gap-3">
          <img src={file.url} alt="Anteprima dell’avatar" className="size-16 rounded-full" />
          <button type="button" className={small} onClick={() => onUse(file.file)}>Usa questo</button>
        </span>
      )}
    </form>
  );
}
