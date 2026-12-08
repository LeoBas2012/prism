import { UserCheck, UserMinus, UserPlus } from "lucide-react";
import { useState } from "react";
import { useData } from "../stores/data";
import { addFriend, answerRequest, removeFriend } from "../stores/friends";
import { useMessages } from "../stores/messages";
import { primary } from "./AuthScreen";
import { IconButton } from "./IconButton";

const guard = (action: Promise<void>) => void action.catch((e) => useMessages.setState({ error: String(e) }));

/** Pulsante di amicizia nell'intestazione di una conversazione. */
export function FriendButton({ peer, name }: { peer: string; name: string }) {
  const state = useData((s) => s.friends[peer]);
  const [confirming, setConfirming] = useState(false);
  if (state === "incoming" || state === "ignored") return null;
  if (state === "outgoing")
    return (
      <span className="flex items-center gap-1 px-1 text-xs text-zinc-500">
        <UserCheck size={14} /> Richiesta inviata
      </span>
    );
  if (state !== "friend") return <IconButton label="Aggiungi agli amici" onClick={() => guard(addFriend(name))}><UserPlus size={16} /></IconButton>;
  return confirming ? (
    <button autoFocus onBlur={() => setConfirming(false)} onClick={() => guard(removeFriend(peer))} className="px-2 text-xs font-semibold text-rose-400">
      Rimuovi davvero
    </button>
  ) : (
    <IconButton label="Rimuovi dagli amici" onClick={() => setConfirming(true)}><UserMinus size={16} /></IconButton>
  );
}

/** Avviso sopra il campo di testo quando la conversazione è una richiesta da accettare. */
export function RequestBar({ peer, name }: { peer: string; name: string }) {
  const state = useData((s) => s.friends[peer]);
  if (state !== "incoming" && state !== "ignored") return null;
  return (
    <div role="region" aria-label="Richiesta" className="glass-raised mx-4 mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm">
      <span className="mr-auto min-w-0">
        {state === "incoming" ? `${name} vuole parlarti. Accettando diventate amici.` : `Stai ignorando ${name}.`}
      </span>
      <button className={`${primary} w-auto! px-3`} onClick={() => guard(answerRequest(peer, true))}>Accetta</button>
      {state === "incoming" && (
        <button className="rounded-lg px-3 py-2 text-zinc-400 hover:bg-white/10" onClick={() => guard(answerRequest(peer, false))}>Ignora</button>
      )}
    </div>
  );
}
