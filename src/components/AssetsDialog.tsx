import { Play, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { can } from "../services/roles";
import { addAsset, removeAsset } from "../stores/assets";
import { useData } from "../stores/data";
import type { AssetKind, Server } from "../types";
import { field, fileInput, primary } from "./AuthScreen";
import { Modal } from "./Dialogs";
import { IconButton } from "./IconButton";

const KINDS: Record<AssetKind, { label: string; hint: string; accept: string }> = {
  emoji: { label: "Emoji", hint: "Immagine o GIF fino a 512 KB. Si scrive :nome:", accept: "image/png,image/jpeg,image/gif,image/webp" },
  sticker: { label: "Sticker", hint: "Immagine o GIF fino a 1 MB.", accept: "image/png,image/jpeg,image/gif,image/webp" },
  sound: { label: "Suoni", hint: "Audio breve fino a 1 MB, per la soundboard in chiamata.", accept: "audio/*" },
};

/** Emoji, sticker e suoni del server: li usa ogni membro, ovunque su Prism. */
export function AssetsDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const myId = useData((s) => s.me.id);
  const current = useData((s) => s.servers.find((x) => x.id === server.id)) ?? server;
  const manage = can(current, myId, "canManageChannels");
  const [kind, setKind] = useState<AssetKind>("emoji");
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  const fail = (e: unknown) => setState({ error: e instanceof Error ? e.message : String(e) });
  const list = current.assets.filter((a) => a.kind === kind);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("file") as File;
    if (!file.size) return;
    setState({ busy: true });
    addAsset(current.id, kind, file, String(data.get("name"))).then(() => {
      setState({});
      form.reset();
    }, fail);
  };

  return (
    <Modal title={`Emoji, sticker e suoni di ${current.name}`} onClose={onClose} className="w-96 space-y-3 p-5">
      <div role="tablist" className="flex gap-1">
        {(Object.keys(KINDS) as AssetKind[]).map((k) => (
          <button key={k} role="tab" aria-selected={k === kind} onClick={() => (setKind(k), setState({}))} className={`rounded-lg px-3 py-1.5 text-sm ${k === kind ? "bg-violet/25" : "text-zinc-400 hover:bg-white/10"}`}>
            {KINDS[k].label}
          </button>
        ))}
      </div>
      <p className="text-xs text-zinc-400">{KINDS[kind].hint}</p>
      <ul className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto">
        {list.map((a) => (
          <li key={a.id} className="group relative flex flex-col items-center gap-1 rounded-lg border border-white/10 p-1.5">
            {kind === "sound" ? (
              <IconButton label={`Ascolta ${a.name}`} onClick={() => void new Audio(a.url).play().catch(fail)}><Play size={16} /></IconButton>
            ) : (
              <img src={a.url} alt="" className={kind === "emoji" ? "size-8 object-contain" : "size-14 object-contain"} />
            )}
            <span className="w-full truncate text-center text-[0.6875rem] text-zinc-400">{a.name}</span>
            {manage && (
              <button aria-label={`Elimina ${a.name}`} onClick={() => removeAsset(current.id, a.id).catch(fail)} className="absolute top-0.5 right-0.5 text-zinc-500 opacity-0 pointer-coarse:opacity-100 group-hover:opacity-100 hover:text-rose-400 focus:opacity-100">
                <Trash2 size={12} />
              </button>
            )}
          </li>
        ))}
        {list.length === 0 && <li className="col-span-4 text-sm text-zinc-500">Ancora niente qui.</li>}
      </ul>
      {manage && (
        <form onSubmit={submit} className="space-y-2">
          <input key={kind} name="file" type="file" required accept={KINDS[kind].accept} aria-label="File" className={fileInput} />
          <input name="name" maxLength={32} placeholder="Nome (vuoto: quello del file)" aria-label="Nome" className={field} />
          <button disabled={state.busy} className={primary}>{state.busy ? "Caricamento…" : "Aggiungi"}</button>
        </form>
      )}
      {state.error && <p role="alert" className="text-xs text-rose-400">{state.error}</p>}
    </Modal>
  );
}
