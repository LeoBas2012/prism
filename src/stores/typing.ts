import { create } from "zustand";

/** Chi sta scrivendo, per conversazione. Ognuno scade da solo. */
export const useTyping = create<{ byChannel: Record<string, string[]> }>()(() => ({ byChannel: {} }));

const timers = new Map<string, ReturnType<typeof setTimeout>>();

export function stopTyping(channelId: string, userId: string) {
  clearTimeout(timers.get(channelId + userId));
  useTyping.setState((s) => ({
    byChannel: { ...s.byChannel, [channelId]: (s.byChannel[channelId] ?? []).filter((id) => id !== userId) },
  }));
}

export function receiveTyping(channelId: string, userId: string) {
  stopTyping(channelId, userId);
  useTyping.setState((s) => ({ byChannel: { ...s.byChannel, [channelId]: [...(s.byChannel[channelId] ?? []), userId] } }));
  timers.set(channelId + userId, setTimeout(() => stopTyping(channelId, userId), 4000));
}
