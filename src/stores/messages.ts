import { create } from "zustand";
import { ME } from "../mocks/data";
import { api } from "../services/api";
import { transport } from "../services/transport";
import type { Message } from "../types";

interface MessageState {
  byChannel: Record<string, Message[]>;
  error: string | null;
  load(channelId: string): Promise<void>;
  send(channelId: string, content: string): Promise<boolean>;
  edit(message: Message, content: string): Promise<void>;
  remove(message: Message): Promise<void>;
}

export const useMessages = create<MessageState>()((set, get) => {
  /** Scrive sul database, poi rilegge il canale: la UI mostra solo ciò che è davvero salvato. */
  const write = async (channelId: string, op: () => Promise<void>) => {
    try {
      await op();
      await get().load(channelId);
      return true;
    } catch (e) {
      set({ error: String(e) });
      return false;
    }
  };

  return {
    byChannel: {},
    error: null,
    load: async (channelId) => {
      try {
        const list = await api.listMessages(channelId);
        set((s) => ({ byChannel: { ...s.byChannel, [channelId]: list }, error: null }));
      } catch (e) {
        set({ error: String(e) });
      }
    },
    send: (channelId, content) => {
      const message: Message = {
        id: crypto.randomUUID(),
        channelId,
        authorId: ME,
        content,
        createdAt: Date.now(),
        editedAt: null,
      };
      return write(channelId, async () => {
        await api.sendMessage(message);
        transport.publish(message);
      });
    },
    edit: async (m, content) => {
      await write(m.channelId, () => api.editMessage(m.id, m.authorId, content, Date.now()));
    },
    remove: async (m) => {
      await write(m.channelId, () => api.deleteMessage(m.id, m.authorId));
    },
  };
});
