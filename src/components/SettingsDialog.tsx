import { Bell, LogOut, Mic, Palette, User, Users, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { supabase } from "../services/supabase";
import { useApp } from "../stores/app";
import { Appearance } from "./Appearance";
import { DeviceSelect } from "./DeviceSelect";
import { Modal } from "./Dialogs";
import { IconButton } from "./IconButton";
import { ProfileSettings, ServerProfileSettings } from "./ProfileSettings";
import { VoiceSettings } from "./VoiceSettings";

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
  { name: "Profilo", icon: User, content: () => <ProfileSettings /> },
  { name: "Profili server", icon: Users, content: () => <ServerProfileSettings /> },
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
