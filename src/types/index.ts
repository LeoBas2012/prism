export interface User {
  id: string;
  name: string;
  color: string;
  avatar?: string | null;
}

export type ChannelKind = "text" | "voice" | "dm";

export interface Channel {
  id: string;
  name: string;
  kind: ChannelKind;
}

export interface Category {
  name: string;
  channels: Channel[];
}

export interface Server {
  id: string;
  name: string;
  color: string;
  ownerId: string | null;
  inviteCode: string;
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
  replyToId: string | null;
  reactions: Reaction[];
}

export interface Reaction {
  id: string;
  userId: string;
  emoji: string;
}
