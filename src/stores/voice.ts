import { isTauri } from "@tauri-apps/api/core";
import type { LocalAudioTrack, Participant, RemoteParticipant, Room, Track, VideoTrack } from "livekit-client";
import { create } from "zustand";
import { isSoundId, playBoardSound, type SoundId } from "../services/boardSounds";
import { isOurFile } from "../services/files";
import { play } from "../services/sounds";
import { must, supabase } from "../services/supabase";
import { channelsOf, useApp } from "./app";
import { setVoiceChannel, useData } from "./data";

interface VoiceState {
  channelId: string | null;
  connected: boolean;
  /** Quando sono entrato, per il contatore. */
  since: number | null;
  /** Identità LiveKit = id utente Supabase. */
  people: string[];
  speaking: string[];
  /** Chi ha il microfono spento. */
  silent: string[];
  /** Tasto push-to-talk premuto. */
  talking: boolean;
  /** Schermi condivisi nel canale, compreso il mio. */
  screens: { id: string; track: VideoTrack }[];
  cameras: { id: string; track: VideoTrack }[];
  toggleCamera(): Promise<void>;
  /** Fa sentire un suono a tutti quelli nel canale. */
  playSound(url: string): Promise<void>;
  error: string | null;
  join(channelId: string): Promise<void>;
  leave(): Promise<void>;
  toggleShare(): Promise<void>;
  setDevice(kind: "audioinput" | "audiooutput", id: string): Promise<void>;
}

export const SHARE = {
  "720": { label: "720p", width: 1280, height: 720, frameRate: 30, bitrate: 2_000_000 },
  "1080": { label: "1080p", width: 1920, height: 1080, frameRate: 30, bitrate: 4_000_000 },
  "1080p60": { label: "1080p 60 fps", width: 1920, height: 1080, frameRate: 60, bitrate: 8_000_000 },
};

/** Suoni della soundboard: solo file del nostro archivio. Si può spammare: il limite (8 ogni 3 secondi per persona) serve solo contro chi inonda la stanza. */
const recentSounds = new Map<string, number[]>();
function playBoard(url: unknown, from: string) {
  const { deafened, speakerId, look } = useApp.getState();
  const volume = look.boardVolume / 100;
  // "builtin:<nome>": uno dei suoni già pronti, che ogni app genera da sé (si invia solo il nome).
  const builtin = typeof url === "string" && url.startsWith("builtin:") ? url.slice(8) : null;
  if (deafened || typeof url !== "string" || (builtin ? !isSoundId(builtin) : !isOurFile(url) || !url.includes("/attachments/assets/"))) return;
  const now = Date.now();
  const recent = (recentSounds.get(from) ?? []).filter((t) => now - t < 3000);
  if (recent.length >= 8) return;
  recentSounds.set(from, [...recent, now]);
  if (builtin) return void playBoardSound(builtin as SoundId, volume, speakerId);
  const audio = new Audio(url);
  audio.volume = volume;
  void (speakerId ? audio.setSinkId(speakerId).catch(() => {}) : Promise.resolve()).then(() => audio.play()).catch(() => {});
}

let room: Room | null = null;
// Caricata alla prima chiamata: pesa più di tutto il resto dell'app messo insieme.
let lk: typeof import("livekit-client") | null = null;
const micOn = () => {
  const { muted, deafened, voiceMode } = useApp.getState();
  // Nel browser non ci sono tasti globali: si resta in attivazione vocale.
  return !muted && !deafened && (voiceMode !== "ptt" || !isTauri() || useVoice.getState().talking);
};
const capture = () => {
  const { micId, noiseSuppression, echoCancellation } = useApp.getState();
  return { noiseSuppression, echoCancellation, ...(micId && { deviceId: micId }) };
};
const audioElements = () => document.querySelectorAll<HTMLAudioElement>("audio[data-voice]");

const idle = { channelId: null, connected: false, since: null, people: [], speaking: [], silent: [], talking: false, screens: [], cameras: [] };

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
    lk = await import("livekit-client");
    const { Room: RoomClass, RoomEvent, Track: TrackLib, VideoPresets } = lk;
    const { speakerId } = useApp.getState();
    // webAudioMix permette volumi oltre il 100%.
    const next = new RoomClass({
      webAudioMix: true,
      audioCaptureDefaults: capture(),
      // 540p: basta per un riquadro e consuma poca banda.
      videoCaptureDefaults: { resolution: VideoPresets.h540.resolution },
      ...(speakerId && { audioOutput: { deviceId: speakerId } }),
    });
    room = next;
    const sync = () => {
      if (room !== next) return;
      const all = [next.localParticipant, ...next.remoteParticipants.values()];
      const videos = (source: Track.Source) =>
        all.flatMap((p) => {
          const publication = p.getTrackPublication(source);
          const track = publication?.videoTrack;
          // Una webcam spenta resta pubblicata ma muta.
          return track && !publication.isMuted ? [{ id: p.identity, track }] : [];
        });
      set({
        people: all.map((p) => p.identity),
        silent: all.filter((p) => !p.isMicrophoneEnabled).map((p) => p.identity),
        screens: videos(TrackLib.Source.ScreenShare),
        cameras: videos(TrackLib.Source.Camera),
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
        if (track.kind !== TrackLib.Kind.Audio) return sync();
        const el = track.attach();
        el.dataset.voice = "";
        document.body.append(el);
        applyVolume(participant);
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        // I <video> sono di React: qui si tolgono solo gli <audio> creati sopra.
        if (track.kind === TrackLib.Kind.Audio) track.detach().forEach((el) => el.remove());
        sync();
      })
      // TrackUnsubscribed arriva prima che la traccia sia rimossa: si rilegge anche qui.
      .on(RoomEvent.TrackUnpublished, sync)
      .on(RoomEvent.TrackMuted, sync)
      .on(RoomEvent.TrackUnmuted, sync)
      .on(RoomEvent.TrackPublished, sync)
      .on(RoomEvent.DataReceived, (data, participant) => {
        try {
          if (participant) playBoard(JSON.parse(new TextDecoder().decode(data)).sound, participant.identity);
        } catch {
          // Dati non nostri: si ignorano.
        }
      })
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
      const body = channelId.startsWith("call-") ? { callId: channelId.slice(5) } : { channelId };
      const { token } = await must(supabase.functions.invoke<{ token: string }>("livekit-token", { body }));
      // Nel frattempo si è usciti o cambiato canale: non connettere.
      if (room !== next) return;
      await next.connect(import.meta.env.VITE_LIVEKIT_URL, token);
      if (room !== next) return void next.disconnect();
      set({ connected: true, since: Date.now() });
      play("join");
      sync();
    } catch (e) {
      if (room !== next) return;
      await get().leave();
      set({ error: `Impossibile entrare: ${e instanceof Error ? e.message : e}` });
      return;
    }
    try {
      // In push-to-talk il microfono si apre e si richiude subito: il primo tasto non perde parole.
      await next.localParticipant.setMicrophoneEnabled(true);
      if (!micOn()) await next.localParticipant.setMicrophoneEnabled(false);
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
      const { width, height, frameRate, bitrate } = SHARE[useApp.getState().shareQuality];
      await me.setScreenShareEnabled(
        !me.isScreenShareEnabled,
        // A 60 fps conta la fluidità (giochi), altrimenti la nitidezza del testo.
        { audio: false, resolution: { width, height, frameRate }, contentHint: frameRate > 30 ? "motion" : "detail" },
        { screenShareEncoding: { maxBitrate: bitrate, maxFramerate: frameRate } },
      );
    } catch (e) {
      // NotAllowedError: selettore annullato.
      if (!(e instanceof Error && e.name === "NotAllowedError")) set({ error: `Condivisione non riuscita: ${e}` });
    }
  },
  toggleCamera: async () => {
    const me = room?.localParticipant;
    if (!me) return;
    set({ error: null });
    try {
      await me.setCameraEnabled(!me.isCameraEnabled);
    } catch {
      set({ error: "Webcam non disponibile: controlla i permessi di Windows." });
    }
  },
  playSound: async (url) => {
    const me = room?.localParticipant;
    if (!me) return;
    playBoard(url, me.identity);
    await me.publishData(new TextEncoder().encode(JSON.stringify({ sound: url })), { reliable: true }).catch(() => set({ error: "Suono non inviato." }));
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
  if (channelId && !channelId.startsWith("call-") && !s.servers.some((server) => channelsOf(server).some((c) => c.id === channelId))) void leave();
});

function applyMic() {
  if (useVoice.getState().connected)
    void room?.localParticipant.setMicrophoneEnabled(micOn()).catch(() => useVoice.setState({ error: "Microfono non disponibile" }));
}

useVoice.subscribe((s, prev) => s.talking !== prev.talking && applyMic());

// Mute, deafen, impostazioni audio e cursori del volume comandano l'audio vero.
useApp.subscribe((s, prev) => {
  if (s.deafened !== prev.deafened || s.volumes !== prev.volumes) room?.remoteParticipants.forEach(applyVolume);
  if (s.muted !== prev.muted || s.deafened !== prev.deafened || s.voiceMode !== prev.voiceMode) applyMic();
  if (room && (s.noiseSuppression !== prev.noiseSuppression || s.echoCancellation !== prev.echoCancellation)) {
    room.options.audioCaptureDefaults = capture();
    const track = room.localParticipant.getTrackPublication(lk!.Track.Source.Microphone)?.track as LocalAudioTrack | undefined;
    void track?.restartTrack(capture()).then(applyMic, () => useVoice.setState({ error: "Microfono non disponibile" }));
  }
});
