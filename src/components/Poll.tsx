import { BarChart3, Plus, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { runCommand } from "../services/commands";
import { parsePoll, tally, voteChanges } from "../services/polls";
import { supabase } from "../services/supabase";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import type { Message } from "../types";
import { field, primary } from "./AuthScreen";
import { Modal } from "./Dialogs";
import { IconButton } from "./IconButton";

export function PollCard({ message }: { message: Message }) {
  const poll = parsePoll(message.content)!;
  const me = useData((s) => s.me.id);
  const users = useData((s) => s.users);
  const [busy, setBusy] = useState(false);
  const votes = tally(poll.options.length, message.reactions, message.authorId);
  const total = votes.reduce((n, v) => n + v.length, 0);

  const vote = async (choice: number) => {
    setBusy(true);
    const mine = message.reactions.filter((r) => r.userId === me).map((r) => r.emoji);
    for (const emoji of voteChanges(poll.options.length, mine, choice)) await useMessages.getState().react(message, emoji);
    setBusy(false);
  };

  return (
    <div className="glass-raised my-1 w-full max-w-sm rounded-xl p-3">
      <p className="mb-2 flex items-start gap-2 font-semibold break-words">
        <BarChart3 size={16} className="mt-1 shrink-0 text-violet" /> {poll.question}
      </p>
      <ul className="space-y-1.5">
        {poll.options.map((option, i) => {
          const mine = votes[i]!.includes(me);
          const share = total ? Math.round((votes[i]!.length / total) * 100) : 0;
          return (
            <li key={i}>
              <button
                aria-pressed={mine}
                disabled={busy}
                title={votes[i]!.map((id) => users[id]?.name ?? "Utente").join(", ")}
                onClick={() => void vote(i)}
                className={`relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-lg border px-3 py-1.5 text-left text-sm ${mine ? "border-violet/70" : "border-white/10 hover:border-white/30"}`}
              >
                <span aria-hidden className="absolute inset-y-0 left-0 bg-violet/25 transition-[width] duration-300" style={{ width: `${share}%` }} />
                <span className="relative min-w-0 break-words">{option}</span>
                <span className="relative shrink-0 text-xs text-zinc-400 tabular-nums">{votes[i]!.length} · {share}%</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[0.6875rem] text-zinc-500">{total === 1 ? "1 voto" : `${total} voti`}</p>
    </div>
  );
}

/** Invia il comando di un sondaggio con le caselle per le app che votano con le reazioni. */
export async function sendPoll(channelId: string, content: string, reactions: string[], replyTo?: string) {
  const id = crypto.randomUUID();
  if (!(await useMessages.getState().send(channelId, content, replyTo, id))) return false;
  const target = channelId.startsWith("dm-") ? { dm_id: id } : { message_id: id };
  await supabase.from("message_reactions").insert(reactions.map((emoji) => ({ emoji, ...target })));
  return true;
}

export function PollDialog({ channelId, onClose }: { channelId: string; onClose: () => void }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // La barra verticale separa le risposte nel comando.
    const command = runCommand(["/sondaggio " + question, ...options].map((p) => p.replaceAll("|", "/")).join(" | "));
    if (!command || "error" in command) return setError("Serve una domanda e almeno due risposte.");
    setBusy(true);
    if (await sendPoll(channelId, command.content, command.reactions!)) return onClose();
    setError("Sondaggio non inviato.");
    setBusy(false);
  };
  return (
    <Modal title="Nuovo sondaggio" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="space-y-2">
        <input autoFocus aria-label="Domanda" placeholder="Domanda" maxLength={200} value={question} onChange={(e) => setQuestion(e.target.value)} className={field} />
        {options.map((option, i) => (
          <div key={i} className="flex items-center gap-1">
            <input aria-label={`Risposta ${i + 1}`} placeholder={`Risposta ${i + 1}`} maxLength={100} value={option} onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))} className={field} />
            {options.length > 2 && <IconButton label={`Togli risposta ${i + 1}`} onClick={() => setOptions(options.filter((_, j) => j !== i))}><X size={14} /></IconButton>}
          </div>
        ))}
        {options.length < 9 && (
          <button type="button" onClick={() => setOptions([...options, ""])} className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white">
            <Plus size={12} /> Aggiungi risposta
          </button>
        )}
        {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
        <button disabled={busy} className={primary}>Crea sondaggio</button>
      </form>
    </Modal>
  );
}
