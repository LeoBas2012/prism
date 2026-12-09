import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { api } from "../services/api";
import { DEFAULT_LOOK, type Look } from "../services/look";
import type { Accent, Background } from "../services/theme";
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
  /** Solo sul telefono: si vede la lista di server e canali invece della conversazione. */
  navOpen: boolean;
  accent: Accent;
  /** Mostrare agli amici il gioco aperto. Spento finché non lo si accende. */
  shareGame: boolean;
  /** Tutto il resto della personalizzazione. */
  look: Look;
  /** Suoni scelti dall'utente (data URL), salvati a parte come lo sfondo. */
  customSounds: Partial<Record<"message" | "ring", string>>;
  shareQuality: "720" | "1080" | "1080p60";
  background: Background | "image" | "custom";
  /** Immagine di sfondo (data URL). Salvata a parte: è grande e non va riscritta a ogni modifica. */
  wallpaper: string;
  /** Intensità dell'effetto vetro, 0-100. */
  glass: number;
  voiceMode: "voice" | "ptt";
  pttKey: string;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  overlay: boolean;
  /** Suoni dell'interfaccia. */
  sounds: boolean;
  /** Dispositivi audio scelti; "" = predefinito di Windows. */
  micId: string;
  speakerId: string;
  /** Volume per utente, 1 = 100%, fino a 2. Solo su questo PC. */
  volumes: Record<string, number>;
  selectServer(id: string): void;
  openChannel(serverId: string, channelId: string): void;
  toggle(key: "showMembers" | "muted" | "deafened" | "sounds" | "noiseSuppression" | "echoCancellation" | "overlay" | "ambientGlow" | "paletteOpen" | "navOpen" | "shareGame"): void;
}

export const channelsOf = (s: Server): Channel[] => [...s.categories.flatMap((c) => c.channels), ...s.threads];

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      serverId: HOME,
      lastChannel: {},
      // Sul telefono la lista dei membri coprirebbe la chat.
      showMembers: !globalThis.matchMedia?.("(max-width: 767px)").matches,
      muted: false,
      deafened: false,
      ambientGlow: true,
      paletteOpen: false,
      navOpen: false,
      accent: "violet",
      shareGame: false,
      look: DEFAULT_LOOK,
      customSounds: {},
      shareQuality: "720",
      background: "prism",
      wallpaper: "",
      glass: 45,
      voiceMode: "voice",
      pttKey: "KeyV",
      noiseSuppression: true,
      echoCancellation: true,
      overlay: true,
      sounds: true,
      micId: "",
      speakerId: "",
      volumes: {},
      selectServer: (serverId) => set({ serverId }),
      openChannel: (serverId, channelId) =>
        set((s) => ({ serverId, navOpen: false, lastChannel: { ...s.lastChannel, [serverId]: channelId } })),
      toggle: (key) => set((s) => ({ [key]: !s[key] })),
    }),
    {
      name: "prism.settings",
      storage: createJSONStorage(() => ({ getItem: api.getKv, setItem: api.setKv, removeItem: async () => {} })),
      partialize: ({ serverId, lastChannel, showMembers, muted, deafened, sounds, ambientGlow, micId, speakerId, volumes, voiceMode, pttKey, noiseSuppression, echoCancellation, overlay, accent, background, glass, shareQuality, look, shareGame }) => ({
        serverId,
        lastChannel,
        showMembers,
        muted,
        deafened,
        sounds,
        ambientGlow,
        micId,
        speakerId,
        volumes,
        voiceMode,
        pttKey,
        noiseSuppression,
        echoCancellation,
        overlay,
        accent,
        background,
        glass,
        shareQuality,
        look,
        shareGame,
      }),
      skipHydration: true,
      // Le impostazioni salvate da versioni vecchie non hanno le voci nuove.
      merge: (saved, current) => ({ ...current, ...(saved as object), look: { ...current.look, ...(saved as Partial<AppState> | undefined)?.look } }),
    },
  ),
);

export const setLook = (patch: Partial<Look>) => useApp.setState((s) => ({ look: { ...s.look, ...patch } }));

/** Torna tutto com'era, tranne suoni e scorciatoie. */
export const resetLook = () =>
  useApp.setState((s) => {
    const { volume, wave, muted, muteKey, deafenKey, overlayKey, lang } = s.look;
    return { accent: "violet", glass: 50, background: "none", ambientGlow: true, look: { ...DEFAULT_LOOK, volume, wave, muted, muteKey, deafenKey, overlayKey, lang } };
  });

const soundKey = (name: "message" | "ring") => `prism.sound.${name}`;
export async function setCustomSound(name: "message" | "ring", data: string) {
  await api.setKv(soundKey(name), data);
  useApp.setState((s) => ({ customSounds: { ...s.customSounds, [name]: data } }));
}
export async function loadCustomSounds() {
  const [message, ring] = await Promise.all([api.getKv(soundKey("message")), api.getKv(soundKey("ring"))]);
  useApp.setState({ customSounds: { message: message ?? "", ring: ring ?? "" } });
}

const WALLPAPER = "prism.wallpaper";
export const loadWallpaper = async () => useApp.setState({ wallpaper: (await api.getKv(WALLPAPER)) ?? "" });
export async function setWallpaper(wallpaper: string) {
  await api.setKv(WALLPAPER, wallpaper);
  useApp.setState({ wallpaper, background: "image" });
}

function pick(servers: Server[], serverId: string, lastChannel: Record<string, string>) {
  const server = servers.find((s) => s.id === serverId) ?? servers[0]!;
  const all = channelsOf(server);
  return { server, channel: all.find((c) => c.id === lastChannel[serverId]) ?? all[0] };
}

/** Il canale a schermo, fuori da React. */
export const currentChannel = () => pick(useData.getState().servers, useApp.getState().serverId, useApp.getState().lastChannel).channel;

/** `channel` manca quando il server non ha canali (es. nessun contatto nei messaggi diretti). */
export function useCurrent(): { server: Server; channel: Channel | undefined } {
  const servers = useData((s) => s.servers);
  const serverId = useApp((s) => s.serverId);
  const lastChannel = useApp((s) => s.lastChannel);
  return pick(servers, serverId, lastChannel);
}
