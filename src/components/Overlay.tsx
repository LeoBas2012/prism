// Finestra separata sopra i giochi: riceve tutto dalla principale, senza Supabase né LiveKit.
import { listen, emit } from "@tauri-apps/api/event";
import { PhysicalPosition } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { MicOff } from "lucide-react";
import { useEffect, useState } from "react";
import { type Accent, applyTheme } from "../services/theme";
import type { User } from "../types";

interface OverlayState {
  unlocked: boolean;
  accent?: Accent;
  customAccent?: string;
  people: { id: string; user: User; speaking: boolean; muted: boolean }[];
}

const PLACE = "prism.overlay.position";

export function Overlay() {
  const [{ unlocked, people }, setState] = useState<OverlayState>({ unlocked: false, people: [] });

  useEffect(() => {
    const window = getCurrentWindow();
    const saved = localStorage.getItem(PLACE);
    // shortcut: se il monitor non c'è più la posizione resta fuori schermo; si azzera cancellando i dati dell'app.
    if (saved) void window.setPosition(new PhysicalPosition(JSON.parse(saved)));
    const moved = window.onMoved(({ payload }) => localStorage.setItem(PLACE, JSON.stringify({ x: payload.x, y: payload.y })));
    const state = listen<OverlayState>("overlay-state", (e) => {
      applyTheme(e.payload.accent ?? "violet", 50, e.payload.customAccent);
      setState(e.payload);
    });
    void state.then(() => emit("overlay-ready"));
    return () => {
      void moved.then((off) => off());
      void state.then((off) => off());
    };
  }, []);

  return (
    <div
      data-tauri-drag-region
      className={`flex h-full flex-col items-start gap-1.5 overflow-hidden rounded-2xl border p-2 ${unlocked ? "cursor-move border-dashed border-violet bg-black/50" : "border-transparent"}`}
    >
      {unlocked && <p className="pointer-events-none text-[0.6875rem] text-zinc-300">Trascina, poi Ctrl+Shift+O</p>}
      {people.map(({ id, user, speaking, muted }) => (
        <div key={id} className="pointer-events-none flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-slab/75 py-1 pr-3 pl-1">
          <span
            className={`grid size-8 shrink-0 place-items-center overflow-hidden rounded-full font-display text-sm font-semibold uppercase ring-2 ${speaking ? "shadow-[0_0_16px_3px_rgb(from_var(--color-violet)_r_g_b/0.85)] ring-violet" : "ring-transparent"}`}
            style={{ background: user.color }}
          >
            {user.avatar ? <img src={user.avatar} alt="" className="size-full object-cover" /> : user.name[0]}
          </span>
          <span className="truncate text-xs font-semibold">{user.name}</span>
          {muted && <MicOff size={12} className="shrink-0 text-rose-400" aria-label="Microfono spento" />}
        </div>
      ))}
    </div>
  );
}
