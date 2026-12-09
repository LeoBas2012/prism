import { isTauri } from "@tauri-apps/api/core";
import { Bell, Keyboard, LogOut, Mic, Palette, ShieldCheck, Store, SlidersHorizontal, User, Users, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { useApp } from "../stores/app";
import { Appearance } from "./Appearance";
import { InterfaceSettings, ShortcutSettings, SoundSettings } from "./Customize";
import { DeviceSelect } from "./DeviceSelect";
import { Modal } from "./Dialogs";
import { IconButton } from "./IconButton";
import { SecuritySettings } from "./Security";
import { Shop } from "./Shop";
import { ProfileSettings, ServerProfileSettings } from "./ProfileSettings";
import { VoiceSettings } from "./VoiceSettings";

function ShareGame() {
  const on = useApp((s) => s.shareGame);
  const toggle = useApp((s) => s.toggle);
  return (
    <label className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3 text-sm">
      <span>
        Mostra a cosa sto giocando
        <span className="block text-xs text-zinc-500">Chi sta nei tuoi server vede il nome del gioco</span>
      </span>
      <input type="checkbox" checked={on} onChange={() => toggle("shareGame")} className="accent-violet" />
    </label>
  );
}

const SECTIONS: { name: string; icon: typeof User; content: () => ReactNode }[] = [
  { name: "Profilo", icon: User, content: () => (
      <>
        <ProfileSettings />
        {isTauri() && <ShareGame />}
      </>
    ) },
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
  { name: "Negozio", icon: Store, content: () => <Shop /> },
  { name: "Interfaccia", icon: SlidersHorizontal, content: () => <InterfaceSettings /> },
  { name: "Suoni e notifiche", icon: Bell, content: () => <SoundSettings /> },
  { name: "Sicurezza", icon: ShieldCheck, content: () => <SecuritySettings /> },
  { name: "Scorciatoie", icon: Keyboard, content: () => <ShortcutSettings /> },
];

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState(SECTIONS[0]!);
  // Muovendo uno slider o un colore la finestra diventa quasi trasparente: si vede subito l'effetto su Prism.
  const [fade, setFade] = useState(false);
  useEffect(() => {
    let held = false;
    let timer = 0;
    const control = (e: Event) => (e.target instanceof Element ? e.target.closest('input[type="range"], input[type="color"]') : null);
    const settle = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => !held && setFade(false), 700);
    };
    const down = (e: Event) => {
      if (control(e)) (held = true), setFade(true);
    };
    const up = () => {
      held = false;
      settle();
    };
    const change = (e: Event) => {
      if (control(e)) setFade(true), settle();
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    document.addEventListener("input", change);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      document.removeEventListener("input", change);
    };
  }, []);
  // Le scorciatoie globali esistono solo nell'app installata.
  const sections = SECTIONS.filter((s) => isTauri() || s.name !== "Scorciatoie");
  const tab = "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm max-md:w-auto max-md:shrink-0 max-md:whitespace-nowrap";
  return (
    <Modal title="Impostazioni" onClose={onClose} fade={fade} className="flex h-[min(34rem,calc(100vh-5rem))] w-[min(42rem,calc(100vw-3rem))] max-md:h-[calc(100dvh-2rem)] max-md:w-[calc(100vw-1rem)] flex-col gap-3 bg-slab/95! p-5">
      <span className="absolute top-3 right-3">
        <IconButton label="Chiudi impostazioni" onClick={onClose}><X size={17} /></IconButton>
      </span>
      <div className="flex min-h-0 flex-1 gap-5 max-md:flex-col max-md:gap-3">
        <nav aria-label="Sezioni" className="flex w-44 shrink-0 flex-col gap-0.5 border-r border-white/10 pr-3 max-md:w-full max-md:flex-row max-md:overflow-x-auto max-md:border-r-0 max-md:border-b max-md:pr-0 max-md:pb-2">
          {sections.map((s) => (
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
