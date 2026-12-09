import { must, supabase } from "../services/supabase";
import { useData } from "./data";
import { announceChange } from "./manage";

export interface PublicServer { id: string; name: string; description: string; icon_url: string | null; members: number; joined: boolean }
export interface Announcement { channel_id: string; channel_name: string; server_id: string; server_name: string }
export interface ServerEvent { id: string; title: string; description: string; starts_at: string; channel_id: string | null; going: string[] }
export interface WelcomeQuestion { id: string; question: string; answers: { id: string; label: string; role_id: string | null }[] }
export interface Template { code: string; name: string }

const rpc = <T>(fn: string, args: object) => must(supabase.rpc(fn, args)) as Promise<T>;

export const listPublic = (q: string) => rpc<PublicServer[]>("public_servers", { q });
export async function joinPublic(sid: string) {
  await rpc("join_public", { sid });
  await useData.getState().load();
}
export async function setPublic(sid: string, listed: boolean, about: string) {
  await rpc("set_server_public", { sid, listed, about });
  await announceChange(sid);
}
export async function setInviteCode(sid: string, code: string) {
  await rpc("set_invite_code", { sid, code });
  await announceChange(sid);
}
export async function setLevels(sid: string, on: boolean) {
  await rpc("set_levels", { sid, on_: on });
  await announceChange(sid);
}

export async function listEvents(sid: string): Promise<ServerEvent[]> {
  const [events, rsvps] = await Promise.all([
    must(supabase.from("server_events").select("id, title, description, starts_at, channel_id").eq("server_id", sid).gt("starts_at", new Date(Date.now() - 3 * 3600e3).toISOString()).order("starts_at")),
    must(supabase.from("event_rsvps").select("event_id, user_id").eq("server_id", sid)),
  ]);
  return (events as Omit<ServerEvent, "going">[]).map((e) => ({ ...e, going: (rsvps as { event_id: string; user_id: string }[]).filter((r) => r.event_id === e.id).map((r) => r.user_id) }));
}
export const createEvent = async (sid: string, title: string, description: string, startsAt: Date, channelId: string | null) =>
  void (await must(supabase.from("server_events").insert({ server_id: sid, title, description, starts_at: startsAt.toISOString(), channel_id: channelId })));
export const deleteEvent = async (id: string) => void (await must(supabase.from("server_events").delete().eq("id", id)));
export async function setGoing(sid: string, eventId: string, userId: string, going: boolean) {
  await must(going ? supabase.from("event_rsvps").insert({ server_id: sid, event_id: eventId }) : supabase.from("event_rsvps").delete().eq("event_id", eventId).eq("user_id", userId));
}

export const listAnnouncements = (q: string) => rpc<Announcement[]>("announcement_channels", { q });
export const followChannel = (source: string, target: string) => rpc("follow_channel", { source, target });
export const unfollowChannel = (source: string, target: string) => rpc("unfollow_channel", { source, target });
export const listFollows = async (serverId: string) => {
  const channels = useData.getState().servers.find((s) => s.id === serverId)?.categories.flatMap((c) => c.channels.map((ch) => ch.id)) ?? [];
  return (await must(supabase.from("channel_follows").select("source_id, target_id").in("target_id", channels))) as { source_id: string; target_id: string }[];
};

export async function listWelcome(sid: string): Promise<WelcomeQuestion[]> {
  const [qs, as] = await Promise.all([
    must(supabase.from("welcome_questions").select("id, question").eq("server_id", sid).order("position")),
    must(supabase.from("welcome_answers").select("id, question_id, label, role_id").eq("server_id", sid).order("position")),
  ]);
  return (qs as { id: string; question: string }[]).map((q) => ({ ...q, answers: (as as { id: string; question_id: string; label: string; role_id: string | null }[]).filter((a) => a.question_id === q.id) }));
}
export const saveWelcome = async (sid: string, questions: { question: string; answers: { label: string; role_id: string | null }[] }[]) => {
  await rpc("save_welcome", { sid, data: questions });
  await announceChange(sid);
};
export async function answerWelcome(sid: string, ids: string[]) {
  await rpc("answer_welcome", { sid, answer_ids: ids });
  await useData.getState().load();
}

export const listXp = async (sid: string) => (await must(supabase.from("member_xp").select("user_id, xp").eq("server_id", sid).order("xp", { ascending: false }).limit(25))) as { user_id: string; xp: number }[];

export const listTemplates = async () => (await must(supabase.from("server_templates").select("code, name").order("created_at"))) as Template[];
export const makeTemplate = (sid: string, tname: string) => rpc<string>("make_template", { sid, tname });
export const deleteTemplate = (tcode: string) => rpc("delete_template", { tcode });
export async function createFromTemplate(tcode: string, serverName: string): Promise<string> {
  const id = await rpc<string>("create_from_template", { tcode, server_name: serverName });
  await useData.getState().load();
  return id;
}
