// Suoni della soundboard che esistono già in ogni server: file in public/sounds. Alla rete arriva solo il nome ("builtin:<nome>").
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

/** Pareggia il volume: i picchi dei file vanno da 0,35 (grilli) a 1,02 (applauso). */
const LEVEL: Record<SoundId, number> = { airhorn: 0.9, quack: 1, clap: 0.8, cricket: 2, sadhorn: 1.1, badumtss: 0.9 };

let shared: AudioContext | null = null;
const decoded = new Map<SoundId, Promise<AudioBuffer>>();

/** Il file si scarica e si decodifica una volta sola; se fallisce si riprova alla prossima volta. */
function load(ctx: AudioContext, id: SoundId) {
  let buffer = decoded.get(id);
  if (!buffer) {
    buffer = fetch(`${import.meta.env.BASE_URL}sounds/${id}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((bytes) => ctx.decodeAudioData(bytes));
    decoded.set(id, buffer);
    buffer.catch(() => decoded.delete(id));
  }
  return buffer;
}

/** Scarica e decodifica tutti i suoni prima del primo clic, così partono subito. */
export function preloadBoardSounds() {
  shared ??= new AudioContext();
  for (const { id } of BOARD_SOUNDS) void load(shared, id).catch(() => {});
}

/** Lo fa sentire a chi ascolta da questo PC, con il volume e l'uscita audio scelti. Ogni chiamata parte subito, sopra quelle in corso. */
export async function playBoardSound(id: SoundId, volume = 0.7, sinkId = "") {
  shared ??= new AudioContext();
  const ctx = shared;
  if (sinkId && "setSinkId" in ctx) await (ctx as AudioContext & { setSinkId(id: string): Promise<void> }).setSinkId(sinkId).catch(() => {});
  if (ctx.state === "suspended") await ctx.resume();
  const buffer = await load(ctx, id).catch(() => null);
  if (!buffer) return;
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.value = volume * LEVEL[id];
  source.buffer = buffer;
  source.connect(gain).connect(ctx.destination);
  source.onended = () => gain.disconnect();
  source.start();
}
