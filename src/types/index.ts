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
  /** Cornice del negozio: colori separati da virgola, forse `spin`. */
  frame?: string;
  statusUntil?: string | null;
  /** Nome su GitHub, non verificato. */
  github?: string | null;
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
  canKick: boolean;
  canBan: boolean;
  canTimeout: boolean;
  canDelete: boolean;
  canViewLog: boolean;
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
  writerRoleIds?: string[];
  /** Modalità lenta: secondi tra un messaggio e l'altro (0 = spenta). */
  slowmode?: number;
  /** Canale vocale a palco: parlano solo gli speaker. */
  isStage?: boolean;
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
  /** Silenziati: utente → fino a quando. Già scaduti non compaiono. */
  timeouts: Record<string, string>;
  /** Approvati da un moderatore, esenti dalla quarantena. */
  approved: string[];
  /** Ore dalla nascita dell'account in cui non si scrive (0 = nessuna quarantena). */
  quarantineHours: number;
  /** Nell'elenco pubblico dei server. */
  isPublic: boolean;
  description: string;
  levelsEnabled: boolean;
  /** Membri che non hanno ancora risposto alle domande di benvenuto. */
  unwelcomed: string[];
}

export interface Message {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  createdAt: number;
  editedAt: number | null;
  /** Il messaggio si cancella da solo a quest'ora. */
  expiresAt?: number | null;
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
