// Suoni della soundboard che esistono già in ogni server. Si generano qui, al momento: niente file da scaricare.
export type SoundId = "airhorn" | "quack" | "clap" | "cricket" | "sadhorn" | "badumtss";

export const BOARD_SOUNDS: { id: SoundId; name: string }[] = [
  { id: "airhorn", name: "Air horn" },
  { id: "quack", name: "Quack" },
  { id: "clap", name: "Applauso" },
  { id: "cricket", name: "Grilli" },
  { id: "sadhorn", name: "Sad horn" },
  { id: "badumtss", name: "Ba dum tss" },
];

export const isSoundId = (id: unknown): id is SoundId => BOARD_SOUNDS.some((s) => s.id === id);

/** Quanto dura ogni suono, in secondi. */
export const LENGTH: Record<SoundId, number> = { airhorn: 1.8, quack: 0.7, clap: 0.8, cricket: 2, sadhorn: 2.4, badumtss: 1.6 };

/** Pareggia il volume: misurati su un contesto offline, i picchi andavano da 0,18 a 0,92. */
const LEVEL: Record<SoundId, number> = { airhorn: 1.8, quack: 2, clap: 1.6, cricket: 2.5, sadhorn: 1.5, badumtss: 0.9 };

/**
 * Costruisce il suono su un contesto (vero, oppure "offline" per provarlo senza altoparlanti) a partire dal secondo `t0`.
 * Ogni nota è un oscillatore con il suo inviluppo; applauso e piatto sono rumore filtrato.
 */
export function buildSound(ctx: BaseAudioContext, id: SoundId, out: AudioNode, t0 = 0) {
  const tone = (o: { type: OscillatorType; freq: number | [number, number]; at: number; end: number; attack?: number; release?: number; gain?: number; detune?: number }, to: AudioNode) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const [from, until] = Array.isArray(o.freq) ? o.freq : [o.freq, o.freq];
    const at = t0 + o.at;
    const end = t0 + o.end;
    const attack = o.attack ?? 0.02;
    const top = o.gain ?? 0.3;
    osc.type = o.type;
    osc.detune.value = o.detune ?? 0;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.linearRampToValueAtTime(until, end);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(top, at + attack);
    gain.gain.setValueAtTime(top, Math.max(at + attack, end - (o.release ?? 0.1)));
    gain.gain.linearRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(to);
    osc.start(at);
    osc.stop(end + 0.02);
    return osc;
  };
  const noise = (o: { at: number; length: number; filter: BiquadFilterType; freq: number; q?: number; gain: number }) => {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * o.length), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = buffer;
    filter.type = o.filter;
    filter.frequency.value = o.freq;
    filter.Q.value = o.q ?? 1;
    gain.gain.setValueAtTime(o.gain, t0 + o.at);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.at + o.length);
    src.connect(filter).connect(gain).connect(out);
    src.start(t0 + o.at);
  };
  const filter = (type: BiquadFilterType, freq: number, q = 1) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(out);
    return f;
  };

  if (id === "airhorn") {
    // Accordo di tre note di tromba, in tre colpi: corto, corto, lungo.
    const horn = filter("lowpass", 3200);
    for (const [at, end] of [[0, 0.3], [0.38, 0.68], [0.76, 1.7]] as const)
      for (const freq of [466, 587, 698]) tone({ type: "sawtooth", freq, at, end, attack: 0.015, release: 0.12, gain: 0.12 }, horn);
  } else if (id === "quack") {
    // Il verso scende di tono ed è "nasale": passa da un filtro stretto.
    const nasal = filter("bandpass", 1100, 2.5);
    for (const at of [0, 0.3]) tone({ type: "sawtooth", freq: [520, 250], at, end: at + 0.22, attack: 0.01, release: 0.06, gain: 0.7 }, nasal);
  } else if (id === "clap") {
    // Più scatti ravvicinati, poi la coda.
    for (const at of [0, 0.014, 0.03, 0.05]) noise({ at, length: 0.04, filter: "bandpass", freq: 1600, q: 0.7, gain: 0.9 });
    noise({ at: 0.06, length: 0.35, filter: "bandpass", freq: 1400, q: 0.9, gain: 0.45 });
  } else if (id === "cricket") {
    // Un seno acuto spezzettato in impulsi veloci, a gruppi di tre.
    for (let group = 0; group < 3; group++)
      for (let beat = 0; beat < 3; beat++) {
        const at = group * 0.62 + beat * 0.15;
        tone({ type: "sine", freq: [4300, 4500], at, end: at + 0.1, attack: 0.01, release: 0.04, gain: 0.18 }, out);
      }
  } else if (id === "sadhorn") {
    // "Wah wah wah waaah": quattro note che scendono, l'ultima scivola e trema.
    const horn = filter("lowpass", 900, 2);
    for (const [at, end, from, to] of [[0, 0.42, 233, 233], [0.5, 0.92, 220, 220], [1, 1.42, 208, 208], [1.5, 2.35, 196, 150]] as const) {
      tone({ type: "sawtooth", freq: [from, to], at, end, attack: 0.05, release: 0.12, gain: 0.3 }, horn);
      tone({ type: "sawtooth", freq: [from, to], at, end, attack: 0.05, release: 0.12, gain: 0.15, detune: 12 }, horn);
    }
    const wobble = ctx.createOscillator();
    const depth = ctx.createGain();
    wobble.frequency.value = 5.5;
    depth.gain.value = 18;
    wobble.connect(depth).connect(horn.frequency);
    wobble.start(t0 + 1.5);
    wobble.stop(t0 + 2.4);
  } else {
    // Cassa ("ba"), tom ("dum") e piatto ("tss").
    tone({ type: "sine", freq: [160, 45], at: 0, end: 0.18, attack: 0.002, release: 0.15, gain: 0.9 }, out);
    tone({ type: "sine", freq: [220, 90], at: 0.22, end: 0.5, attack: 0.002, release: 0.25, gain: 0.8 }, out);
    noise({ at: 0.22, length: 0.12, filter: "bandpass", freq: 2200, q: 0.6, gain: 0.4 });
    noise({ at: 0.62, length: 0.95, filter: "highpass", freq: 6500, gain: 0.35 });
  }
}

let shared: AudioContext | null = null;

/** Lo fa sentire a chi ascolta da questo PC, con il volume e l'uscita audio scelti. */
export async function playBoardSound(id: SoundId, volume = 0.7, sinkId = "") {
  shared ??= new AudioContext();
  if (sinkId && "setSinkId" in shared) await (shared as AudioContext & { setSinkId(id: string): Promise<void> }).setSinkId(sinkId).catch(() => {});
  if (shared.state === "suspended") await shared.resume();
  const master = shared.createGain();
  master.gain.value = volume * LEVEL[id];
  master.connect(shared.destination);
  buildSound(shared, id, master, shared.currentTime + 0.02);
  setTimeout(() => master.disconnect(), (LENGTH[id] + 0.5) * 1000);
}
