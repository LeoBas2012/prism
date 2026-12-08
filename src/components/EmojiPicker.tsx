import { type ReactNode, useState } from "react";
import { onScreen } from "../services/onScreen";
import { assetsFor } from "../stores/assets";
import { IconButton } from "./IconButton";

// shortcut: una selezione fissa; per tutte le emoji c'è già Win+. di Windows.
const EMOJI = "👍 👎 ❤️ 😂 🤣 😊 😍 😎 😉 🙂 🤔 😅 😭 😢 😡 😱 🥳 🤯 😴 🙄 😬 🤝 👏 🙌 🙏 💪 👀 🔥 ✨ 🎉 💯 ✅ ❌ ❓ ❗ 💀 🤡 👻 🚀 🎮 ⛏️ 🍕 ☕ 🍺 🎵 💡 ⭐ 💜".split(" ");

export function EmojiPicker({ label, icon, onPick, up = true }: { label: string; icon: ReactNode; onPick: (emoji: string, url?: string) => void; up?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative flex" onKeyDown={(e) => e.key === "Escape" && setOpen(false)} onMouseLeave={() => setOpen(false)}>
      <IconButton label={label} pressed={open} onClick={() => setOpen((v) => !v)}>{icon}</IconButton>
      {open && (
        <span ref={onScreen} className={`absolute right-0 z-30 ${up ? "bottom-full pb-1" : "top-full pt-1"}`}>
          <span className="glass-raised grid max-h-64 w-72 grid-cols-8 overflow-y-auto rounded-xl bg-slab/95! p-1.5">
            {assetsFor("emoji").map((e) => (
              <button
                key={e.id}
                type="button"
                title={`:${e.name}:`}
                aria-label={e.name}
                className="grid place-items-center rounded-md p-1 hover:bg-white/10"
                onClick={() => {
                  setOpen(false);
                  onPick(`:${e.name}:`, e.url);
                }}
              >
                <img src={e.url} alt="" className="size-5 object-contain" />
              </button>
            ))}
            {EMOJI.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="rounded-md p-1 text-lg hover:bg-white/10"
                onClick={() => {
                  setOpen(false);
                  onPick(emoji);
                }}
              >
                {emoji}
              </button>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}
