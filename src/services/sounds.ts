import { useApp } from "../stores/app";
import { useData } from "../stores/data";

// Note in Hz, suonate in sequenza: salgono quando qualcosa si accende, scendono quando si spegne.
const SOUNDS = {
  message: [880, 1175],
  mute: [440, 330],
  unmute: [330, 440],
  deafen: [392, 262],
  undeafen: [262, 392],
  join: [523, 659, 784],
  ring: [784, 988, 1175, 988, 784, 988, 1175],
  calling: [440, 440],
  leave: [784, 659, 523],
};

let context: (AudioContext & { setSinkId?(id: string): Promise<void> }) | undefined;
let sink = "";

const groupOf = (name: keyof typeof SOUNDS) => (name === "message" ? "message" : name === "ring" || name === "calling" ? "call" : "voice");
let ringing: HTMLAudioElement | null = null;

export function stopRing() {
  ringing?.pause();
}

export function play(name: keyof typeof SOUNDS) {
  const { sounds, speakerId, look, customSounds } = useApp.getState();
  if (!sounds || look.muted.includes(groupOf(name)) || useData.getState().me.status === "dnd") return;
  const own = name === "message" || name === "ring" ? customSounds[name] : "";
  if (own) {
    // Una suoneria lunga non si sovrappone a se stessa.
    if (name === "ring" && ringing && !ringing.paused) return;
    const audio = new Audio(own);
    if (name === "ring") ringing = audio;
    audio.volume = look.volume / 100;
    void (speakerId ? audio.setSinkId(speakerId).catch(() => {}) : Promise.resolve()).then(() => audio.play()).catch(() => {});
    return;
  }
  const ctx = (context ??= new AudioContext() as NonNullable<typeof context>);
  if (sink !== speakerId) {
    sink = speakerId;
    void ctx.setSinkId?.(speakerId).catch(() => {});
  }
  void ctx.resume();
  SOUNDS[name].forEach((hz, i) => {
    const at = ctx.currentTime + i * 0.07;
    const osc = new OscillatorNode(ctx, { frequency: hz, type: look.wave });
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    // Le onde quadra e a sega suonano più forte a parità di volume.
    const peak = (0.08 * look.volume) / 50 / (look.wave === "square" || look.wave === "sawtooth" ? 2.5 : 1);
    gain.gain.linearRampToValueAtTime(peak, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.13);
  });
}

// Il caricamento delle impostazioni salvate non è un clic: niente suono.
useApp.subscribe((s, prev) => {
  if (!useApp.persist.hasHydrated()) return;
  if (s.deafened !== prev.deafened) play(s.deafened ? "deafen" : "undeafen");
  else if (s.muted !== prev.muted) play(s.muted ? "mute" : "unmute");
});
