import { Phone, PhoneOff } from "lucide-react";
import { answer, hangup, useCalls } from "../stores/calls";
import { useData } from "../stores/data";
import { Avatar } from "./Avatar";

/** Chiamata in arrivo o in partenza, sopra qualunque schermata. */
export function CallBanner() {
  const { call, notice } = useCalls();
  const peer = useData((s) => (call ? s.users[call.peerId] : undefined));
  if (notice && !call)
    return (
      <button onClick={() => useCalls.setState({ notice: null })} className="glass-raised fixed top-12 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slab/95! px-4 py-2 text-sm text-rose-400">
        {notice}
      </button>
    );
  if (!call || call.accepted || !peer) return null;
  return (
    <div role="alertdialog" aria-label="Chiamata" className="glass-raised fixed top-12 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl bg-slab/95! py-2 pr-2 pl-3 shadow-[0_0_34px_-6px_rgb(from_var(--color-violet)_r_g_b/0.8)]">
      <Avatar user={peer} size={40} />
      <span className="mr-2">
        <span className="block text-sm font-semibold">{peer.name}</span>
        <span className="block animate-pulse text-xs text-zinc-400">{call.incoming ? "Ti sta chiamando…" : "Sto chiamando…"}</span>
      </span>
      {call.incoming && (
        <button aria-label="Rispondi" title="Rispondi" onClick={() => void answer()} className="grid size-10 place-items-center rounded-full bg-emerald-600 hover:bg-emerald-500">
          <Phone size={18} />
        </button>
      )}
      <button aria-label={call.incoming ? "Rifiuta" : "Annulla"} title={call.incoming ? "Rifiuta" : "Annulla"} onClick={() => void hangup()} className="grid size-10 place-items-center rounded-full bg-rose-600 hover:bg-rose-500">
        <PhoneOff size={18} />
      </button>
    </div>
  );
}
