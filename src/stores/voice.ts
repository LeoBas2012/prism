import { type Participant, type RemoteParticipant, Room, RoomEvent, Track, type VideoTrack } from "livekit-client";
import { create } from "zustand";
import { play } from "../services/sounds";
import { must, supabase } from "../services/supabase";
import { channelsOf, useApp } from "./app";
import { setVoiceChannel, useData } from "./data";

interface VoiceState {
  channelId: string | null;
  connected: boolean;
  /** Identità LiveKit = id utente Supabase. */
  people: string[];
  speaking: string[];
  /** Schermi condivisi nel canale, compreso il mio. */
  screens: { id: string; track: VideoTrack }[];
  error: string | null;
  join(channelId: string): Promise<void>;
  leave(): Promise<void>;
  toggleShare(): Promise<void>;
  setDevice(kind: "audioinput" | "audiooutput", id: string): Promise<void>;
}

let room: Room | null = null;
const micOn = () => !useApp.getState().muted && !useApp.getState().deafened;
const audioElements = () => document.querySelectorAll<HTMLAudioElement>("audio[data-voice]");

const idle = { channelId: null, connected: false, people: [], speaking: [], screens: [] };

/** Silenziare tutto passa dal volume: con webAudioMix gli elementi <audio> sono già muti. */
function applyVolume(p: RemoteParticipant) {
  const { deafened, volumes } = useApp.getState();
  p.setVolume(deafened ? 0 : (volumes[p.identity] ?? 1));
}

export const useVoice = create<VoiceState>()((set, get) => ({
  ...idle,
  error: null,
  join: async (channelId) => {
    if (get().channelId === channelId) return;
    await get().leave();
    set({ channelId, error: null });
    const { micId, speakerId } = useApp.getState();
    // webAudioMix permette volumi oltre il 100%.
    const next = new Room({
      webAudioMix: true,
      ...(micId && { audioCaptureDefaults: { deviceId: micId } }),
      ...(speakerId && { audioOutput: { deviceId: speakerId } }),
    });
    room = next;
    const sync = () => {
      if (room !== next) return;
      const all = [next.localParticipant, ...next.remoteParticipants.values()];
      set({
        people: all.map((p) => p.identity),
        screens: all.flatMap((p) => {
          const track = p.getTrackPublication(Track.Source.ScreenShare)?.videoTrack;
          return track ? [{ id: p.identity, track }] : [];
        }),
      });
    };
    next
      .on(RoomEvent.ParticipantConnected, () => {
        play("join");
        sync();
      })
      .on(RoomEvent.ParticipantDisconnected, () => {
        play("leave");
        sync();
      })
      .on(RoomEvent.ActiveSpeakersChanged, (list: Participant[]) => set({ speaking: list.map((p) => p.identity) }))
      .on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
        if (track.kind !== Track.Kind.Audio) return sync();
        const el = track.attach();
        el.dataset.voice = "";
        document.body.append(el);
        applyVolume(participant);
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        // I <video> sono di React: qui si tolgono solo gli <audio> creati sopra.
        if (track.kind === Track.Kind.Audio) track.detach().forEach((el) => el.remove());
        sync();
      })
      // TrackUnsubscribed arriva prima che la traccia sia rimossa: si rilegge anche qui.
      .on(RoomEvent.TrackUnpublished, sync)
      .on(RoomEvent.LocalTrackPublished, sync)
      // Scatta anche con "Interrompi condivisione" di Windows.
      .on(RoomEvent.LocalTrackUnpublished, sync)
      .on(RoomEvent.Disconnected, () => {
        if (room !== next) return;
        room = null;
        audioElements().forEach((el) => el.remove());
        play("leave");
        set({ ...idle, error: "Connessione vocale persa" });
      });
    try {
      const { token } = await must(supabase.functions.invoke<{ token: string }>("livekit-token", { body: { channelId } }));
      // Nel frattempo si è usciti o cambiato canale: non connettere.
      if (room !== next) return;
      await next.connect(import.meta.env.VITE_LIVEKIT_URL, token);
      if (room !== next) return void next.disconnect();
      set({ connected: true });
      play("join");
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
    if (get().connected) play("leave");
    room = null;
    audioElements().forEach((el) => el.remove());
    set(idle);
    await old?.disconnect();
  },
  toggleShare: async () => {
    const me = room?.localParticipant;
    if (!me) return;
    set({ error: null });
    try {
      // Senza audio di sistema: rimanderebbe agli altri le loro voci.
      await me.setScreenShareEnabled(!me.isScreenShareEnabled, { audio: false });
    } catch (e) {
      // NotAllowedError: selettore annullato.
      if (!(e instanceof Error && e.name === "NotAllowedError")) set({ error: `Condivisione non riuscita: ${e}` });
    }
  },
  setDevice: async (kind, id) => {
    useApp.setState(kind === "audioinput" ? { micId: id } : { speakerId: id });
    set({ error: null });
    try {
      await room?.switchActiveDevice(kind, id || "default", id !== "");
    } catch (e) {
      set({ error: `Dispositivo non utilizzabile: ${e instanceof Error ? e.message : e}` });
    }
  },
}));

useVoice.subscribe((s) => setVoiceChannel(s.connected ? s.channelId : null));

// Server lasciato, eliminato o espulsione: si esce anche dalla voce.
useData.subscribe((s) => {
  const { channelId, leave } = useVoice.getState();
  if (channelId && !s.servers.some((server) => channelsOf(server).some((c) => c.id === channelId))) void leave();
});

// Mute, deafen e cursori del volume comandano l'audio vero.
useApp.subscribe((s, prev) => {
  if (s.deafened !== prev.deafened || s.volumes !== prev.volumes) room?.remoteParticipants.forEach(applyVolume);
  if (s.muted === prev.muted && s.deafened === prev.deafened) return;
  if (useVoice.getState().connected)
    void room?.localParticipant.setMicrophoneEnabled(micOn()).catch(() => useVoice.setState({ error: "Microfono non disponibile" }));
});
