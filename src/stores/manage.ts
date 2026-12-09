import { removeFiles, uploadAvatar } from "../services/files";
import { must, supabase } from "../services/supabase";
import type { Role, StatusType } from "../types";
import { serverChannel, useData } from "./data";

/** Dopo una modifica: rilegge i dati e avvisa gli altri membri (chi perde l'accesso non riceve eventi dal database). */
export async function announceChange(serverId: string) {
  const channel = serverChannel(serverId);
  if (channel?.state === "joined") void channel.send({ type: "broadcast", event: "reload", payload: {} });
  await useData.getState().load();
}

/** Le policy rifiutano update e delete in silenzio: zero righe è un errore. */
async function touched(query: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  if ((await must(query))!.length === 0) throw new Error("Operazione non consentita");
}

/** Messaggi e thread del canale vanno con lui. */
export async function deleteChannel(serverId: string, channelId: string) {
  await must(supabase.rpc("delete_channel", { cid: channelId }));
  await announceChange(serverId);
}

export async function setStage(serverId: string, channelId: string, on: boolean) {
  await must(supabase.rpc("set_stage", { cid: channelId, on_: on }));
  await announceChange(serverId);
}

export async function kickMember(serverId: string, userId: string) {
  await must(supabase.rpc("kick_member", { sid: serverId, uid: userId }));
  await disconnectFromVoice(serverId, userId);
  await announceChange(serverId);
}

export async function banMember(serverId: string, userId: string, why: string) {
  await must(supabase.rpc("ban_member", { sid: serverId, uid: userId, why }));
  await disconnectFromVoice(serverId, userId);
  await announceChange(serverId);
}

export async function unbanMember(serverId: string, userId: string) {
  await must(supabase.rpc("unban_member", { sid: serverId, uid: userId }));
}

/** `minutes` = 0 toglie il silenzio. */
export async function timeoutMember(serverId: string, userId: string, minutes: number) {
  await must(supabase.rpc("timeout_member", { sid: serverId, uid: userId, minutes }));
  await announceChange(serverId);
}

export async function approveMember(serverId: string, userId: string) {
  await must(supabase.rpc("approve_member", { sid: serverId, uid: userId }));
  await announceChange(serverId);
}

export async function setSlowmode(serverId: string, channelId: string, seconds: number) {
  await must(supabase.rpc("set_slowmode", { cid: channelId, seconds }));
  await announceChange(serverId);
}

export async function setQuarantine(serverId: string, hours: number) {
  await must(supabase.rpc("set_quarantine", { sid: serverId, hours }));
  await announceChange(serverId);
}

export const reportMessage = async (messageId: string, why: string) => void (await must(supabase.rpc("report_message", { mid: messageId, why })));
export const resolveReport = async (id: string, remove: boolean) => void (await must(supabase.rpc("resolve_report", { rid: id, remove })));

/** Chi è stato tolto dal server esce anche dalle stanze vocali. */
async function disconnectFromVoice(serverId: string, userId: string) {
  const { error } = await supabase.functions.invoke("livekit-token", { body: { kick: { serverId, userId } } });
  if (error) throw new Error("Tolto dal server, ma non è stato possibile scollegarlo dalla voce.");
}

export async function createRole(serverId: string, name: string, color: string) {
  await must(supabase.from("server_roles").insert({ server_id: serverId, name, color }));
  await announceChange(serverId);
}

export async function updateRole(serverId: string, role: Role) {
  const { id, name, color, canPin, canManageChannels } = role;
  await touched(supabase.from("server_roles").update({ name, color, can_pin: canPin, can_manage_channels: canManageChannels }).eq("id", id).select());
  await announceChange(serverId);
}

export async function deleteRole(serverId: string, roleId: string) {
  await touched(supabase.from("server_roles").delete().eq("id", roleId).select());
  await announceChange(serverId);
}

export async function assignRole(serverId: string, userId: string, roleId: string, on: boolean) {
  await touched(
    on
      ? supabase.from("member_roles").insert({ server_id: serverId, user_id: userId, role_id: roleId }).select()
      : supabase.from("member_roles").delete().eq("user_id", userId).eq("role_id", roleId).select(),
  );
  await announceChange(serverId);
}

export async function setChannelAccess(serverId: string, channelId: string, isPrivate: boolean, roles: string[], users: string[]) {
  await must(supabase.rpc("set_channel_access", { cid: channelId, private: isPrivate, roles, users }));
  await announceChange(serverId);
}

export async function setChannelWriters(serverId: string, channelId: string, community: boolean, users: string[], roles: string[] = []) {
  await must(supabase.rpc("set_channel_writers", { cid: channelId, community, users, roles }));
  await announceChange(serverId);
}

/** `null` toglie l'immagine. */
export async function setServerIcon(serverId: string, file: File | null) {
  const { me, servers } = useData.getState();
  const url = file && (await uploadAvatar(me.id, file));
  await touched(supabase.from("servers").update({ icon_url: url }).eq("id", serverId).select("id"));
  const old = servers.find((s) => s.id === serverId)?.icon;
  if (old) await removeFiles(old);
  await announceChange(serverId);
}

export async function reorderChannels(serverId: string, ids: string[]) {
  await must(supabase.rpc("reorder_channels", { sid: serverId, ids }));
  await announceChange(serverId);
}

/** `avatar`: file nuovo, `null` per tornare a quello globale, assente per non toccarlo. */
export async function setServerProfile(serverId: string, patch: { nickname?: string; bio?: string; avatar?: File | null }) {
  const { me, servers } = useData.getState();
  const old = servers.find((s) => s.id === serverId)?.profiles[me.id]?.avatar;
  const { avatar, ...text } = patch;
  const picture = avatar === undefined ? {} : { avatar_url: avatar && (await uploadAvatar(me.id, avatar)) };
  await touched(supabase.from("server_profiles").upsert({ server_id: serverId, user_id: me.id, ...text, ...picture }).select());
  if (avatar !== undefined && old) await removeFiles(old);
  await announceChange(serverId);
}

export async function updateProfile(patch: { status_type?: StatusType; custom_status?: string; bio?: string; decoration?: string; effect?: string; badge?: string; tag?: string; frame?: string; custom_status_until?: string | null; github?: string | null }) {
  await touched(supabase.from("profiles").update(patch).eq("id", useData.getState().me.id).select());
  await useData.getState().load();
}
