import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Menu, Minus, Search, Square, X } from "lucide-react";
import { useApp } from "../stores/app";
import { PrismLogo } from "./PrismLogo";
import { UpdateButton } from "./UpdateButton";

const controls = [
  { label: "Riduci a icona", icon: Minus, size: 15, hover: "hover:bg-white/10", run: () => getCurrentWindow().minimize() },
  { label: "Ingrandisci", icon: Square, size: 12, hover: "hover:bg-white/10", run: () => getCurrentWindow().toggleMaximize() },
  { label: "Chiudi", icon: X, size: 15, hover: "hover:bg-rose-600", run: () => getCurrentWindow().close() },
];

export function Titlebar() {
  const toggle = useApp((s) => s.toggle);
  return (
    <header data-tauri-drag-region className="glass relative z-30 flex h-10 shrink-0 items-center border-x-0 border-t-0 pl-3 max-md:h-12 max-md:gap-2 max-md:px-2">
      <button aria-label="Server e canali" onClick={() => toggle("navOpen")} className="grid size-10 place-items-center md:hidden">
        <Menu size={20} />
      </button>
      <div className="pointer-events-none flex flex-1 items-center gap-2 max-md:hidden">
        <PrismLogo size={18} />
        <span className="font-display text-[0.8125rem] font-semibold tracking-wide">Prism</span>
      </div>
      <button
        onClick={() => toggle("paletteOpen")}
        className="glass-raised flex h-6 w-72 max-md:h-8 max-md:w-auto max-md:flex-1 items-center gap-2 rounded-md px-2 text-xs text-zinc-400 hover:text-zinc-100"
      >
        <Search size={12} /> Cerca o salta a…
        <kbd className="ml-auto font-sans text-[0.625rem] max-md:hidden">Ctrl K</kbd>
      </button>
      <div data-tauri-drag-region className="flex h-full flex-1 justify-end max-md:flex-none">
        <UpdateButton />
        {isTauri() && controls.map(({ label, icon: Icon, size, hover, run }) => (
          <button
            key={label}
            aria-label={label}
            onClick={() => void run()}
            className={`grid w-11 place-items-center text-zinc-400 transition-colors hover:text-white ${hover}`}
          >
            <Icon size={size} />
          </button>
        ))}
      </div>
    </header>
  );
}
