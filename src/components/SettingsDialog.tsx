import { Bell, LogOut, Mic, Palette, User, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { STATUS } from "../services/roles";
import { supabase } from "../services/supabase";
import { useApp } from "../stores/app";
import { setAvatar, useData } from "../stores/data";
import { updateProfile } from "../stores/manage";
import type { StatusType } from "../types";
import { Appearance } from "./Appearance";
import { Avatar } from "./Avatar";
import { DeviceSelect } from "./DeviceSelect";
import { Modal } from "./Dialogs";
import { IconButton } from "./IconButton";
import { VoiceSettings } from "./VoiceSettings";

function AvatarPicker() {
  const me = useData((s) => s.me);
  const [upload, setUpload] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <>
      <label className="mb-3 flex cursor-pointer items-center gap-3 text-sm hover:text-white">
        <Avatar user={me} size={56} />
        {upload.busy ? "Caricamento…" : "Cambia avatar"}
        <input
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          className="sr-only"
          disabled={upload.busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setUpload({ busy: true });
            setAvatar(file).then(
              () => setUpload({}),
              (err) => setUpload({ error: String(err) }),
            );
          }}
        />
      </label>
      {upload.error && <p role="alert" className="mb-2 text-xs text-rose-400">{upload.error}</p>}
    </>
  );
}

function Profile() {
  const me = useData((s) => s.me);
  const [error, setError] = useState("");
  const save = (patch: Parameters<typeof updateProfile>[0]) => {
    setError("");
    updateProfile(patch).catch((e) => setError(String(e)));
  };
  const input = "w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm outline-none focus:border-violet";
  return (
    <div className="space-y-2">
      <select value={me.status ?? "online"} aria-label="Stato" onChange={(e) => save({ status_type: e.target.value as StatusType })} className={input}>
        {(["online", "idle", "dnd", "invisible"] as const).map((k) => (
          <option key={k} value={k} className="bg-slab">{STATUS[k].label}</option>
        ))}
      </select>
      <input
        defaultValue={me.customStatus}
        maxLength={100}
        placeholder="Messaggio di stato"
        aria-label="Messaggio di stato"
        onBlur={(e) => e.target.value !== me.customStatus && save({ custom_status: e.target.value.trim() })}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={input}
      />
      <textarea
        defaultValue={me.bio}
        maxLength={300}
        rows={3}
        placeholder="Bio"
        aria-label="Bio"
        onBlur={(e) => e.target.value !== me.bio && save({ bio: e.target.value.trim() })}
        className={`${input} resize-none`}
      />
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

function Notifications() {
  const { sounds, toggle } = useApp();
  return (
    <>
      <label className="mb-2 flex items-center justify-between text-sm">
        Suoni
        <input type="checkbox" checked={sounds} onChange={() => toggle("sounds")} className="accent-violet" />
      </label>
      <p className="text-[11px] text-zinc-500">Con lo stato "Non disturbare" non arrivano né suoni né notifiche.</p>
    </>
  );
}

const SECTIONS: { name: string; icon: typeof User; content: () => ReactNode }[] = [
  { name: "Profilo", icon: User, content: () => <><AvatarPicker /><Profile /></> },
  {
    name: "Voce e audio",
    icon: Mic,
    content: () => (
      <>
        <DeviceSelect kind="audioinput" label="Microfono" />
        <DeviceSelect kind="audiooutput" label="Uscita audio" />
        <VoiceSettings />
      </>
    ),
  },
  { name: "Aspetto", icon: Palette, content: () => <Appearance /> },
  { name: "Notifiche", icon: Bell, content: () => <Notifications /> },
];

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState(SECTIONS[0]!);
  const tab = "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm";
  return (
    <Modal title="Impostazioni" onClose={onClose} className="flex h-[min(34rem,calc(100vh-5rem))] w-[min(42rem,calc(100vw-3rem))] flex-col gap-3 bg-slab/95! p-5">
      <span className="absolute top-3 right-3">
        <IconButton label="Chiudi impostazioni" onClick={onClose}><X size={17} /></IconButton>
      </span>
      <div className="flex min-h-0 flex-1 gap-5">
        <nav aria-label="Sezioni" className="flex w-44 shrink-0 flex-col gap-0.5 border-r border-white/10 pr-3">
          {SECTIONS.map((s) => (
            <button
              key={s.name}
              autoFocus={s === SECTIONS[0]}
              aria-current={s === current ? "page" : undefined}
              onClick={() => setCurrent(s)}
              className={`${tab} ${s === current ? "bg-violet/25 text-white" : "text-zinc-400 hover:bg-white/10"}`}
            >
              <s.icon size={15} /> {s.name}
            </button>
          ))}
          <button onClick={() => void supabase.auth.signOut()} className={`${tab} mt-auto text-rose-400 hover:bg-white/10`}>
            <LogOut size={15} /> Esci dall’account
          </button>
        </nav>
        <section aria-label={current.name} className="min-w-0 flex-1 overflow-y-auto pr-1">
          {current.content()}
        </section>
      </div>
    </Modal>
  );
}
