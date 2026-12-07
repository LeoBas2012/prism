import { type Participant, Room, RoomEvent, Track } from "livekit-client";
import { create } from "zustand";
import { must, supabase } from "../services/supabase";
import { channelsOf, useApp } from "./app";
import { useData } from "./data";

interface VoiceState {
  channelId: string | null;
  connected: boolean;
  /** Identità LiveKit = id utente Supabase. */
  people: string[];
  speaking: string[];
  error: string | null;
  join(channelId: string): Promise<void>;
  leave(): Promise<void>;
}

let room: Room | null = null;
const micOn = () => !useApp.getState().muted && !useApp.getState().deafened;
const audioElements = () => document.querySelectorAll<HTMLAudioElement>("audio[data-voice]");

const idle = { channelId: null, connected: false, people: [], speaking: [] };

export const useVoice = create<VoiceState>()((set, get) => ({
  ...idle,
  error: null,
  join: async (channelId) => {
    if (get().channelId === channelId) return;
    await get().leave();
    set({ channelId, error: null });
    const next = new Room();
    room = next;
    const sync = () => set({ people: [next.localParticipant, ...next.remoteParticipants.values()].map((p) => p.identity) });
    next
      .on(RoomEvent.ParticipantConnected, sync)
      .on(RoomEvent.ParticipantDisconnected, sync)
      .on(RoomEvent.ActiveSpeakersChanged, (list: Participant[]) => set({ speaking: list.map((p) => p.identity) }))
      .on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind !== Track.Kind.Audio) return;
        const el = track.attach();
        el.dataset.voice = "";
        el.muted = useApp.getState().deafened;
        document.body.append(el);
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((el) => el.remove()))
      .on(RoomEvent.Disconnected, () => {
        if (room !== next) return;
        room = null;
        audioElements().forEach((el) => el.remove());
        set({ ...idle, error: "Connessione vocale persa" });
      });
    try {
      const { token } = await must(supabase.functions.invoke<{ token: string }>("livekit-token", { body: { channelId } }));
      // Nel frattempo si è usciti o cambiato canale: non connettere.
      if (room !== next) return;
      await next.connect(import.meta.env.VITE_LIVEKIT_URL, token);
      if (room !== next) return void next.disconnect();
      set({ connected: true });
      sync();
    } catch (e) {
      if (room !== next) return;
      await get().leave();
      set({ error: `Impossibile entrare: ${e instanceof Error ? e.message : e}` });
      return;
    }
    try {
      await next.localParticipant.setMicrophoneEnabled(micOn());
    } catch {
      // Si resta connessi in sola ascolto.
      set({ error: "Microfono non disponibile: controlla i permessi di Windows." });
    }
  },
  leave: async () => {
    const old = room;
    room = null;
    audioElements().forEach((el) => el.remove());
    set(idle);
    await old?.disconnect();
  },
}));

// Server lasciato, eliminato o espulsione: si esce anche dalla voce.
useData.subscribe((s) => {
  const { channelId, leave } = useVoice.getState();
  if (channelId && !s.servers.some((server) => channelsOf(server).some((c) => c.id === channelId))) void leave();
});

// Mute e deafen della barra utente comandano l'audio vero.
useApp.subscribe((s, prev) => {
  if (s.muted === prev.muted && s.deafened === prev.deafened) return;
  audioElements().forEach((el) => (el.muted = s.deafened));
  if (useVoice.getState().connected)
    void room?.localParticipant.setMicrophoneEnabled(micOn()).catch(() => useVoice.setState({ error: "Microfono non disponibile" }));
});
