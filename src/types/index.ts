export interface User {
  id: string;
  name: string;
  color: string;
  avatar?: string | null;
  status?: StatusType;
  customStatus?: string;
  bio?: string;
  banner?: string | null;
  decoration?: string;
  effect?: string;
  badge?: string;
  tag?: string;
  /** Un contatto che risponde da solo (Gemini). */
  isBot?: boolean;
}

/** Come un utente si presenta in un server; i campi vuoti usano il profilo globale. */
export interface ServerProfile {
  nickname: string;
  bio: string;
  avatar: string | null;
}

export type StatusType = "online" | "idle" | "dnd" | "invisible";

export interface Role {
  id: string;
  name: string;
  color: string;
  canPin: boolean;
  canManageChannels: boolean;
}

export type ChannelKind = "text" | "voice" | "dm" | "forum" | "thread";

export interface Channel {
  id: string;
  name: string;
  kind: ChannelKind;
  isPrivate?: boolean;
  /** Per i thread: canale di appartenenza, messaggio di partenza e autore. */
  parentId?: string;
  fromMessage?: string | null;
  createdBy?: string | null;
  allowedRoleIds?: string[];
  allowedUserIds?: string[];
  /** Community: scrivono solo il proprietario e `writerIds`. */
  isCommunity?: boolean;
  writerIds?: string[];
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
  icon?: string | null;
  /** Il server a cui tutti sono iscritti. */
  official?: boolean;
  categories: Category[];
  memberIds: string[];
  roles: Role[];
  /** Ruoli assegnati, per utente. */
  memberRoles: Record<string, string[]>;
  profiles: Record<string, ServerProfile>;
  assets: Asset[];
  threads: Channel[];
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
  /** Scritto da un webhook: nome del bot. */
  botName?: string | null;
}

export type AssetKind = "emoji" | "sticker" | "sound";

export interface Asset {
  id: string;
  kind: AssetKind;
  name: string;
  url: string;
}

export interface Reaction {
  super: boolean;
  id: string;
  userId: string;
  emoji: string;
}
