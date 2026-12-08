import { must, supabase } from "../services/supabase";
import { useApp } from "./app";
import { useData } from "./data";
import { announceChange } from "./manage";

/** Apre un thread (o un post del forum) e ci si sposta. */
export async function createThread(serverId: string, parentId: string, title: string, options: { messageId?: string; body?: string } = {}) {
  const id = (await must(
    supabase.rpc("create_thread", { parent: parentId, title, message: options.messageId ?? null, body: options.body ?? null }),
  )) as string;
  await announceChange(serverId);
  useApp.getState().openChannel(serverId, id);
}

export async function deleteThread(serverId: string, id: string, parentId: string) {
  const rows = await must(supabase.from("channels").delete().eq("id", id).select());
  if (rows.length === 0) throw new Error("Operazione non consentita");
  useApp.getState().openChannel(serverId, parentId);
  await announceChange(serverId);
}

/** I thread di un canale, dal più recente. */
export const threadsOf = (serverId: string, parentId: string) =>
  (useData.getState().servers.find((s) => s.id === serverId)?.threads ?? []).filter((t) => t.parentId === parentId);
