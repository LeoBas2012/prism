export type Status = "online" | "idle" | "dnd" | "offline";

export interface User {
  id: string;
  name: string;
  status: Status;
  role: string;
  color: string;
  bio: string;
}

export type ChannelKind = "text" | "voice" | "dm";

export interface Channel {
  id: string;
  name: string;
  kind: ChannelKind;
  topic?: string;
}

export interface Category {
  name: string;
  channels: Channel[];
}

export interface Server {
  id: string;
  name: string;
  color: string;
  categories: Category[];
  memberIds: string[];
}

export interface Message {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  createdAt: number;
  editedAt: number | null;
}
