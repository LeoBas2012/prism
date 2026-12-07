import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Message } from "../types";

export interface Api {
  listMessages(channelId: string): Promise<Message[]>;
  sendMessage(message: Message): Promise<void>;
  editMessage(id: string, authorId: string, content: string, editedAt: number): Promise<void>;
  deleteMessage(id: string, authorId: string): Promise<void>;
  seedMessages(messages: Message[]): Promise<void>;
  getKv(key: string): Promise<string | null>;
  setKv(key: string, value: string): Promise<void>;
}

const native: Api = {
  listMessages: (channelId) => invoke("list_messages", { channelId }),
  sendMessage: (message) => invoke("send_message", { message }),
  editMessage: (id, authorId, content, editedAt) => invoke("edit_message", { id, authorId, content, editedAt }),
  deleteMessage: (id, authorId) => invoke("delete_message", { id, authorId }),
  seedMessages: (messages) => invoke("seed_messages", { messages }),
  getKv: (key) => invoke("get_kv", { key }),
  setKv: (key, value) => invoke("set_kv", { key, value }),
};

// Solo per lavorare sulla UI nel browser (`npm run dev`) senza Tauri.
const read = (): Message[] => JSON.parse(localStorage.getItem("prism.messages") ?? "[]");
const write = (m: Message[]) => localStorage.setItem("prism.messages", JSON.stringify(m));

const browser: Api = {
  listMessages: async (channelId) =>
    read().filter((m) => m.channelId === channelId).sort((a, b) => a.createdAt - b.createdAt),
  sendMessage: async (message) => write([...read(), message]),
  editMessage: async (id, authorId, content, editedAt) =>
    write(read().map((m) => (m.id === id && m.authorId === authorId ? { ...m, content, editedAt } : m))),
  deleteMessage: async (id, authorId) => write(read().filter((m) => !(m.id === id && m.authorId === authorId))),
  seedMessages: async (messages) => {
    if (localStorage.getItem("prism.messages") === null) write(messages);
  },
  getKv: async (key) => localStorage.getItem(key),
  setKv: async (key, value) => localStorage.setItem(key, value),
};

export const api: Api = isTauri() ? native : browser;
