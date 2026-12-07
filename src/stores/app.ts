import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { HOME, servers } from "../mocks/data";
import { api } from "../services/api";
import type { Channel, Server } from "../types";

interface AppState {
  serverId: string;
  /** Ultimo canale aperto per ogni server. */
  lastChannel: Record<string, string>;
  showMembers: boolean;
  muted: boolean;
  deafened: boolean;
  ambientGlow: boolean;
  voiceChannelId: string | null;
  paletteOpen: boolean;
  selectServer(id: string): void;
  openChannel(serverId: string, channelId: string): void;
  toggle(key: "showMembers" | "muted" | "deafened" | "ambientGlow" | "paletteOpen"): void;
  leaveVoice(): void;
}

export const channelsOf = (s: Server): Channel[] => s.categories.flatMap((c) => c.channels);

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      serverId: "studio",
      lastChannel: {},
      showMembers: true,
      muted: false,
      deafened: false,
      ambientGlow: true,
      voiceChannelId: null,
      paletteOpen: false,
      selectServer: (serverId) => set({ serverId }),
      openChannel: (serverId, channelId) =>
        set((s) => {
          const channel = servers.flatMap(channelsOf).find((c) => c.id === channelId);
          return {
            serverId,
            lastChannel: { ...s.lastChannel, [serverId]: channelId },
            ...(channel?.kind === "voice" ? { voiceChannelId: channelId } : {}),
          };
        }),
      toggle: (key) => set((s) => ({ [key]: !s[key] })),
      leaveVoice: () =>
        set((s) => {
          // Se si sta guardando il canale vocale appena lasciato, torna al primo canale.
          const viewing = s.lastChannel[s.serverId] === s.voiceChannelId;
          const first = channelsOf(servers.find((x) => x.id === s.serverId)!)[0]!.id;
          return {
            voiceChannelId: null,
            lastChannel: viewing ? { ...s.lastChannel, [s.serverId]: first } : s.lastChannel,
          };
        }),
    }),
    {
      name: "prism.settings",
      storage: createJSONStorage(() => ({ getItem: api.getKv, setItem: api.setKv, removeItem: async () => {} })),
      partialize: ({ serverId, lastChannel, showMembers, muted, deafened, ambientGlow }) => ({
        serverId,
        lastChannel,
        showMembers,
        muted,
        deafened,
        ambientGlow,
      }),
      skipHydration: true,
    },
  ),
);

export function useCurrent(): { server: Server; channel: Channel } {
  const serverId = useApp((s) => s.serverId);
  const channelId = useApp((s) => s.lastChannel[s.serverId]);
  const server = servers.find((s) => s.id === serverId) ?? servers.find((s) => s.id === HOME)!;
  const all = channelsOf(server);
  return { server, channel: all.find((c) => c.id === channelId) ?? all[0]! };
}
