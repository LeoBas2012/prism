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

export function play(name: keyof typeof SOUNDS) {
  const { sounds, speakerId } = useApp.getState();
  if (!sounds || useData.getState().me.status === "dnd") return;
  const ctx = (context ??= new AudioContext() as NonNullable<typeof context>);
  if (sink !== speakerId) {
    sink = speakerId;
    void ctx.setSinkId?.(speakerId).catch(() => {});
  }
  void ctx.resume();
  SOUNDS[name].forEach((hz, i) => {
    const at = ctx.currentTime + i * 0.07;
    const osc = new OscillatorNode(ctx, { frequency: hz });
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.08, at + 0.01);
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
