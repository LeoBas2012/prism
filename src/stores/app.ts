import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { api } from "../services/api";
import type { Channel, Server } from "../types";
import { HOME, useData } from "./data";

interface AppState {
  serverId: string;
  /** Ultimo canale aperto per ogni server. */
  lastChannel: Record<string, string>;
  showMembers: boolean;
  muted: boolean;
  deafened: boolean;
  ambientGlow: boolean;
  paletteOpen: boolean;
  /** Dispositivi audio scelti; "" = predefinito di Windows. */
  micId: string;
  speakerId: string;
  /** Volume per utente, 1 = 100%, fino a 2. Solo su questo PC. */
  volumes: Record<string, number>;
  selectServer(id: string): void;
  openChannel(serverId: string, channelId: string): void;
  toggle(key: "showMembers" | "muted" | "deafened" | "ambientGlow" | "paletteOpen"): void;
}

export const channelsOf = (s: Server): Channel[] => s.categories.flatMap((c) => c.channels);

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      serverId: HOME,
      lastChannel: {},
      showMembers: true,
      muted: false,
      deafened: false,
      ambientGlow: true,
      paletteOpen: false,
      micId: "",
      speakerId: "",
      volumes: {},
      selectServer: (serverId) => set({ serverId }),
      openChannel: (serverId, channelId) =>
        set((s) => ({ serverId, lastChannel: { ...s.lastChannel, [serverId]: channelId } })),
      toggle: (key) => set((s) => ({ [key]: !s[key] })),
    }),
    {
      name: "prism.settings",
      storage: createJSONStorage(() => ({ getItem: api.getKv, setItem: api.setKv, removeItem: async () => {} })),
      partialize: ({ serverId, lastChannel, showMembers, muted, deafened, ambientGlow, micId, speakerId, volumes }) => ({
        serverId,
        lastChannel,
        showMembers,
        muted,
        deafened,
        ambientGlow,
        micId,
        speakerId,
        volumes,
      }),
      skipHydration: true,
    },
  ),
);

/** `channel` manca quando il server non ha canali (es. nessun contatto nei messaggi diretti). */
export function useCurrent(): { server: Server; channel: Channel | undefined } {
  const servers = useData((s) => s.servers);
  const serverId = useApp((s) => s.serverId);
  const channelId = useApp((s) => s.lastChannel[s.serverId]);
  const server = servers.find((s) => s.id === serverId) ?? servers[0]!;
  const all = channelsOf(server);
  return { server, channel: all.find((c) => c.id === channelId) ?? all[0] };
}
