export interface User {
  id: string;
  name: string;
  color: string;
  avatar?: string | null;
  status?: StatusType;
  customStatus?: string;
  bio?: string;
}

export type StatusType = "online" | "idle" | "dnd" | "invisible";

export interface Role {
  id: string;
  name: string;
  color: string;
  canPin: boolean;
  canManageChannels: boolean;
}

export type ChannelKind = "text" | "voice" | "dm";

export interface Channel {
  id: string;
  name: string;
  kind: ChannelKind;
  isPrivate?: boolean;
  allowedRoleIds?: string[];
  allowedUserIds?: string[];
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
  roles: Role[];
  /** Ruoli assegnati, per utente. */
  memberRoles: Record<string, string[]>;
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
  pinned: boolean;
}

export interface Reaction {
  id: string;
  userId: string;
  emoji: string;
}
