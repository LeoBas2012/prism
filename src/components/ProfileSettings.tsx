import { filePick } from "./AuthScreen";
import { useState } from "react";
import { asMember, STATUS } from "../services/roles";
import { HOME, setPicture, useData } from "../stores/data";
import { setServerProfile, updateProfile } from "../stores/manage";
import type { StatusType, User } from "../types";
import { DECORATIONS, EFFECTS } from "../services/cosmetics";
import { STATUS_FOR, type StatusFor, untilFor } from "../services/shop";
import { AvatarMaker } from "./AiTools";
import { ProfileHeader } from "./ProfileHeader";

const input = "w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm outline-none focus:border-violet";
const BADGES = ["⭐", "🔥", "💎", "👑", "🎮", "🎵", "🐱", "🌙", "⚡", "🍀"];

/** Esegue un salvataggio mostrando attesa ed errore. */
function useSave() {
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  const run = (action: () => Promise<void>) => {
    setState({ busy: true });
    action().then(
      () => setState({}),
      (e) => setState({ error: e instanceof Error ? e.message : String(e) }),
    );
  };
  return { ...state, run };
}

function Picture({ label, busy, onPick, onRemove }: { label: string; busy?: boolean; onPick: (file: File) => void; onRemove?: () => void }) {
  return (
    <span className="flex items-center gap-2">
      <label className={filePick}>
        {busy ? "Caricamento…" : label}
        <input
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onPick(file);
          }}
        />
      </label>
      {onRemove && (
        <button onClick={onRemove} disabled={busy} className="text-xs text-zinc-400 hover:text-rose-300">Togli</button>
      )}
    </span>
  );
}

/** Anteprima uguale alla scheda che vedono gli altri. */
function Preview({ user, username }: { user: User; username: string }) {
  return (
    <div className="glass-raised relative mb-3 overflow-hidden rounded-2xl p-4">
      <ProfileHeader key={user.effect} user={user} username={username} />
    </div>
  );
}

export function ProfileSettings() {
  const me = useData((s) => s.me);
  const { busy, error, run } = useSave();
  const [lasts, setLasts] = useState<StatusFor>("never");
  const save = (patch: Parameters<typeof updateProfile>[0]) => run(() => updateProfile(patch));
  const picture = (kind: "avatar" | "banner", label: string) => (
    <Picture label={label} busy={busy} onPick={(f) => run(() => setPicture(kind, f))} onRemove={me[kind] ? () => run(() => setPicture(kind, null)) : undefined} />
  );
  return (
    <div className="space-y-2">
      <Preview user={me} username={me.name} />
      <div className="flex flex-wrap gap-3">
        {picture("avatar", "Cambia avatar")}
        {picture("banner", "Cambia banner")}
      </div>
      <p className="text-[0.6875rem] text-zinc-500">Le GIF restano animate (massimo 5 MB).</p>
      <input defaultValue={me.github ?? ""} key={me.github ?? ""} maxLength={39} placeholder="Nome su GitHub (non verificato)" aria-label="Nome su GitHub" onBlur={(e) => { const v = e.target.value.trim(); if (v !== (me.github ?? "")) save({ github: v || null }); }} className={input} />
      <AvatarMaker onUse={(f) => run(() => setPicture("avatar", f))} />
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <select value={me.status ?? "online"} aria-label="Stato" onChange={(e) => save({ status_type: e.target.value as StatusType })} className={input}>
        {(["online", "idle", "dnd", "invisible"] as const).map((k) => (
          <option key={k} value={k} className="bg-slab">{STATUS[k].label}</option>
        ))}
      </select>
      <div className="flex gap-2">
        <input
          defaultValue={me.customStatus}
          maxLength={100}
          placeholder="Messaggio di stato"
          aria-label="Messaggio di stato"
          onBlur={(e) => e.target.value !== me.customStatus && save({ custom_status: e.target.value.trim(), custom_status_until: untilFor(lasts) })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className={input}
        />
        <select
          value={lasts}
          aria-label="Durata dello stato"
          onChange={(e) => {
            const choice = e.target.value as StatusFor;
            setLasts(choice);
            if (me.customStatus) save({ custom_status_until: untilFor(choice) });
          }}
          className={`${input} w-32 shrink-0`}
        >
          {Object.entries(STATUS_FOR).map(([k, label]) => (
            <option key={k} value={k} className="bg-slab">{label}</option>
          ))}
        </select>
      </div>
      <textarea
        defaultValue={me.bio}
        maxLength={300}
        rows={3}
        placeholder="Bio"
        aria-label="Bio"
        onBlur={(e) => e.target.value !== me.bio && save({ bio: e.target.value.trim() })}
        className={`${input} resize-none`}
      />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-zinc-400">
          Cornice avatar
          <select value={me.frame ? "__frame" : (me.decoration ?? "")} onChange={(e) => e.target.value !== "__frame" && save({ decoration: e.target.value, frame: "" })} className={input}>
            <option value="" className="bg-slab">Nessuna</option>
            {me.frame && <option value="__frame" className="bg-slab">Dal negozio</option>}
            {Object.entries(DECORATIONS).map(([k, label]) => (
              <option key={k} value={k} className="bg-slab">{label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-zinc-400">
          Effetto scheda
          <select value={me.effect ?? ""} onChange={(e) => save({ effect: e.target.value })} className={input}>
            <option value="" className="bg-slab">Nessuno</option>
            {Object.entries(EFFECTS).map(([k, label]) => (
              <option key={k} value={k} className="bg-slab">{label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-zinc-400">
          Badge accanto al nome
          <select value={me.badge ?? ""} onChange={(e) => save({ badge: e.target.value })} className={input}>
            <option value="" className="bg-slab">Nessuno</option>
            {BADGES.map((b) => (
              <option key={b} value={b} className="bg-slab">{b}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-zinc-400">
          Etichetta (max 6)
          <input
            defaultValue={me.tag}
            maxLength={6}
            onBlur={(e) => e.target.value.trim() !== me.tag && save({ tag: e.target.value.trim() })}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className={input}
          />
        </label>
      </div>
    </div>
  );
}

function ServerForm({ serverId }: { serverId: string }) {
  const me = useData((s) => s.me);
  const server = useData((s) => s.servers.find((x) => x.id === serverId));
  const { busy, error, run } = useSave();
  if (!server) return null;
  const own = server.profiles[me.id];
  const save = (patch: Parameters<typeof setServerProfile>[1]) => run(() => setServerProfile(serverId, patch));
  return (
    <div className="space-y-2">
      <Preview user={asMember(server, me)} username={me.name} />
      <Picture label="Avatar per questo server" busy={busy} onPick={(avatar) => save({ avatar })} onRemove={own?.avatar ? () => save({ avatar: null }) : undefined} />
      <input
        defaultValue={own?.nickname}
        maxLength={32}
        placeholder={`Nickname (vuoto: ${me.name})`}
        aria-label="Nickname in questo server"
        onBlur={(e) => e.target.value.trim() !== (own?.nickname ?? "") && save({ nickname: e.target.value.trim() })}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={input}
      />
      <textarea
        defaultValue={own?.bio}
        maxLength={300}
        rows={3}
        placeholder="Bio per questo server (vuota: quella generale)"
        aria-label="Bio in questo server"
        onBlur={(e) => e.target.value.trim() !== (own?.bio ?? "") && save({ bio: e.target.value.trim() })}
        className={`${input} resize-none`}
      />
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <p className="text-[0.6875rem] text-zinc-500">Le menzioni usano sempre il tuo nome utente (@{me.name}).</p>
    </div>
  );
}

export function ServerProfileSettings() {
  const servers = useData((s) => s.servers).filter((s) => s.id !== HOME);
  const [chosen, setChosen] = useState("");
  const serverId = servers.some((s) => s.id === chosen) ? chosen : servers[0]?.id;
  if (!serverId) return <p className="text-sm text-zinc-400">Entra in un server per avere un profilo diverso lì.</p>;
  return (
    <div className="space-y-2">
      <select value={serverId} aria-label="Server" onChange={(e) => setChosen(e.target.value)} className={input}>
        {servers.map((s) => (
          <option key={s.id} value={s.id} className="bg-slab">{s.name}</option>
        ))}
      </select>
      <ServerForm key={serverId} serverId={serverId} />
    </div>
  );
}
