import { isTauri } from "@tauri-apps/api/core";
import { sendNotification } from "@tauri-apps/plugin-notification";
import { create } from "zustand";
import { play } from "../services/sounds";
import { must, supabase } from "../services/supabase";
import { useApp } from "./app";
import { HOME, useData } from "./data";
import { useVoice } from "./voice";

export interface Call {
  id: string;
  peerId: string;
  incoming: boolean;
  accepted: boolean;
}

interface Row {
  id: string;
  caller_id: string;
  callee_id: string;
  accepted: boolean;
  created_at: string;
}

/** Quanto squilla prima di arrendersi. */
const RING_MS = 40_000;

export const useCalls = create<{ call: Call | null; notice: string | null }>()(() => ({ call: null, notice: null }));

export const roomOf = (callId: string) => `call-${callId}`;

let ringing: ReturnType<typeof setInterval> | undefined;
let timeout: ReturnType<typeof setTimeout> | undefined;

const toCall = (r: Row): Call => {
  const incoming = r.callee_id === useData.getState().me.id;
  return { id: r.id, peerId: incoming ? r.caller_id : r.callee_id, incoming, accepted: r.accepted };
};

/** Cambia chiamata e tiene allineati squillo e scadenza. */
function set(call: Call | null) {
  const previous = useCalls.getState().call;
  useCalls.setState({ call });
  if (previous?.id === call?.id && previous?.accepted === call?.accepted) return;
  clearInterval(ringing);
  clearTimeout(timeout);
  if (!call || call.accepted) return;
  const sound = () => play(call.incoming ? "ring" : "calling");
  sound();
  ringing = setInterval(sound, 2500);
  timeout = setTimeout(() => {
    if (!call.incoming) useCalls.setState({ notice: "Nessuna risposta." });
    void hangup();
  }, RING_MS);
}

/** La chiamata è finita (da una parte o dall'altra): si esce dalla stanza. */
function ended() {
  const { call } = useCalls.getState();
  set(null);
  if (call && useVoice.getState().channelId === roomOf(call.id)) void useVoice.getState().leave();
}

export async function hangup() {
  const { call } = useCalls.getState();
  if (!call) return;
  ended();
  await must(supabase.from("calls").delete().eq("id", call.id)).catch(() => {});
}

export async function startCall(peerId: string) {
  useCalls.setState({ notice: null });
  try {
    await hangup();
    // Una chiamata rimasta appesa (app chiusa di colpo) non deve bloccare le successive.
    await must(supabase.from("calls").delete().eq("caller_id", useData.getState().me.id));
    const row = (await must(supabase.from("calls").insert({ callee_id: peerId }).select().single())) as Row;
    set(toCall(row));
    await useVoice.getState().join(roomOf(row.id));
  } catch {
    useCalls.setState({ notice: "Chiamata non riuscita." });
  }
}

export async function answer() {
  const { call } = useCalls.getState();
  if (!call) return;
  try {
    const rows = await must(supabase.from("calls").update({ accepted: true }).eq("id", call.id).select());
    if (rows.length === 0) return ended();
    set({ ...call, accepted: true });
    useApp.getState().openChannel(HOME, `dm-${call.peerId}`);
    await useVoice.getState().join(roomOf(call.id));
  } catch {
    useCalls.setState({ notice: "Impossibile rispondere." });
  }
}

async function incoming(row: Row) {
  // Vecchie righe rimaste appese non squillano.
  if (Date.now() - Date.parse(row.created_at) > RING_MS || useCalls.getState().call) return;
  if (!useData.getState().users[row.caller_id]) await useData.getState().load();
  set(toCall(row));
  const { users, me } = useData.getState();
  if (isTauri() && !document.hasFocus() && me.status !== "dnd")
    sendNotification({ title: users[row.caller_id]?.name ?? "Prism", body: "📞 Ti sta chiamando" });
}

export function subscribeCalls() {
  const mine = () => useData.getState().me.id;
  supabase
    .channel("calls")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "calls" }, (p) => {
      const row = p.new as Row;
      if (row.callee_id === mine()) void incoming(row);
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "calls" }, (p) => {
      const row = p.new as Row;
      if (useCalls.getState().call?.id === row.id) set(toCall(row));
    })
    // Le eliminazioni portano solo l'id.
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "calls" }, (p) => {
      if (useCalls.getState().call?.id === (p.old as { id: string }).id) ended();
    })
    .subscribe(async (status) => {
      if (status !== "SUBSCRIBED") return;
      // Chiamata arrivata mentre eravamo scollegati.
      const { data } = await supabase.from("calls").select().eq("callee_id", mine()).eq("accepted", false);
      if (data?.[0]) void incoming(data[0] as Row);
    });
}

// Lasciando la stanza (disconnetti, altro canale, connessione persa) la chiamata si chiude.
useVoice.subscribe((s, prev) => {
  const { call } = useCalls.getState();
  if (!call || prev.channelId !== roomOf(call.id)) return;
  // Anche se l'altro sparisce senza chiudere (app chiusa di colpo) la chiamata finisce.
  if (s.channelId !== prev.channelId || (prev.people.includes(call.peerId) && !s.people.includes(call.peerId))) void hangup();
});
