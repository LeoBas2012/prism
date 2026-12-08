import { create } from "zustand";
import { must, supabase } from "../services/supabase";
import { useData } from "./data";

export const useUnread = create<{ byChannel: Record<string, { unread: number; mentions: number }> }>()(() => ({ byChannel: {} }));

// Letture ravvicinate: vale solo l'ultima.
let latest = 0;

export async function refreshUnread() {
  const seq = ++latest;
  const { data, error } = await supabase.rpc("unread_summary");
  if (error || seq !== latest) return;
  const rows = data as { channel: string; unread: number; mentions: number }[];
  useUnread.setState({ byChannel: Object.fromEntries(rows.filter((r) => useData.getState().friends[r.channel.slice(3)] !== "ignored").map((r) => [r.channel, r])) });
}

export async function markRead(channelId: string) {
  // Il pallino sparisce subito, senza aspettare il server.
  useUnread.setState(({ byChannel: { [channelId]: _, ...rest } }) => ({ byChannel: rest }));
  latest++;
  await must(supabase.rpc("mark_read", { conversation: channelId })).catch(() => {});
  await refreshUnread();
}
