import { Shapes } from "lucide-react";
import { FeatureTile } from "./FeatureIcon";
import { type ReactNode, useState } from "react";
import { onScreen } from "../services/onScreen";
import { sendActivity } from "./Activity";
import { IconButton } from "./IconButton";
import { PollDialog } from "./Poll";

const FEATURES = [
  { name: "Sondaggio", kind: null, icon: "poll" },
  { name: "Lavagna", kind: "board", icon: "board" },
  { name: "Tris", kind: "tris", icon: "tris" },
  { name: "Scacchi", kind: "chess", icon: "chess" },
  { name: "YouTube e musica", kind: "watch", icon: "watch" },
] as const;

/** "Aggiungi funzionalità": in chat è un'icona, in vocale un pulsante con la scritta. */
export function FeatureMenu({ channelId, trigger }: { channelId: string; trigger?: (open: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const [polling, setPolling] = useState(false);
  const toggle = () => setOpen((v) => !v);
  return (
    <span className="relative flex" onKeyDown={(e) => e.key === "Escape" && setOpen(false)} onMouseLeave={() => setOpen(false)}>
      {trigger ? trigger(toggle) : <IconButton label="Aggiungi funzionalità" pressed={open} onClick={toggle}><Shapes size={17} /></IconButton>}
      {open && (
        <span ref={onScreen} className="anim-pop absolute right-0 bottom-full z-30 pb-1">
          <span className="glass-raised flex w-56 flex-col rounded-xl bg-slab/95! p-1">
            {FEATURES.map((f) => (
              <button
                key={f.name}
                type="button"
                className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/10"
                onClick={() => {
                  setOpen(false);
                  if (f.kind) void sendActivity(channelId, f.kind);
                  else setPolling(true);
                }}
              >
                <FeatureTile kind={f.icon} size={26} />
                {f.name}
              </button>
            ))}
          </span>
        </span>
      )}
      {polling && <PollDialog channelId={channelId} onClose={() => setPolling(false)} />}
    </span>
  );
}
