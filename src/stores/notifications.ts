import { create } from "zustand";
import { must, supabase } from "../services/supabase";

/** Canali e conversazioni silenziati (id del canale o `dm-<utente>`): niente suoni né notifiche. */
export const useMutes = create<{ muted: string[] }>()(() => ({ muted: [] }));

export async function loadMutes() {
  const { data } = await supabase.from("channel_mutes").select("channel");
  if (data) useMutes.setState({ muted: data.map((r) => r.channel as string) });
}

export async function toggleMute(channel: string) {
  const on = !useMutes.getState().muted.includes(channel);
  useMutes.setState(({ muted }) => ({ muted: on ? [...muted, channel] : muted.filter((c) => c !== channel) }));
  try {
    await must(on ? supabase.from("channel_mutes").insert({ channel }) : supabase.from("channel_mutes").delete().eq("channel", channel));
  } catch (e) {
    await loadMutes();
    throw e;
  }
}

export interface Quiet { from: number | null; to: number | null }

export async function loadQuiet(): Promise<Quiet> {
  const { data } = await supabase.from("push_prefs").select("quiet_start, quiet_end").maybeSingle();
  return { from: data?.quiet_start ?? null, to: data?.quiet_end ?? null };
}

export async function saveQuiet({ from, to }: Quiet) {
  await must(supabase.rpc("set_quiet_hours", { from_hour: from, to_hour: to, zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" }));
}

let mutesFor = "";
/** Carica i silenzi una volta per account. */
export function ensureMutes(userId: string) {
  if (mutesFor === userId) return;
  mutesFor = userId;
  void loadMutes();
}
