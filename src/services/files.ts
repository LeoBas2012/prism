import { supabase } from "./supabase";

const bucket = () => supabase.storage.from("attachments");
const PUBLIC = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/attachments/`;
export const MAX_FILE = 25 * 1024 * 1024;

// Windows lascia vuoto o storpia il tipo di alcuni file: lo si deduce dall'estensione.
const BY_EXT: Record<string, string> = { zip: "application/zip", txt: "text/plain", md: "text/plain", log: "text/plain", weba: "audio/webm", m4a: "audio/mp4" };

export const isOurFile = (url: string | undefined): url is string => !!url?.startsWith(PUBLIC);

async function upload(path: string, file: Blob, type: string): Promise<string> {
  const { error } = await bucket().upload(path, file.slice(0, file.size, type));
  if (error) throw new Error(`Caricamento non riuscito: ${error.message}`);
  return bucket().getPublicUrl(path).data.publicUrl;
}

/** Carica un allegato e restituisce il markdown da mettere nel messaggio. */
export async function uploadAttachment(userId: string, file: File): Promise<string> {
  const name = file.name.replace(/[^\w.-]+/g, "_").slice(-60) || "file";
  const type = BY_EXT[name.split(".").pop()!.toLowerCase()] ?? file.type;
  // Cartella casuale: il bucket è pubblico, l'URL non deve essere indovinabile.
  const url = await upload(`chat/${userId}/${crypto.randomUUID()}/${name}`, file, type);
  return `${type.startsWith("image/") ? "!" : ""}[${name}](${url})`;
}

/** Cancella dallo storage i file citati in un testo (le policy permettono solo i propri). */
export async function removeFiles(text: string): Promise<void> {
  const paths = text.split(PUBLIC).slice(1).map((part) => part.split(/[)\s]/)[0]!);
  if (paths.length > 0) await bucket().remove(paths);
}

const MAX_GIF = 5 * 1024 * 1024;

/** Le GIF passano intere per restare animate; le altre immagini si ritagliano al centro e si riducono. */
async function uploadPicture(userId: string, file: File, width: number, height: number): Promise<string> {
  const path = `avatars/${userId}/${crypto.randomUUID()}`;
  if (file.type === "image/gif") {
    if (file.size > MAX_GIF) throw new Error("La GIF supera i 5 MB.");
    return upload(`${path}.gif`, file, "image/gif");
  }
  const image = await createImageBitmap(file);
  const scale = Math.max(width / image.width, height / image.height);
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d")!.drawImage(image, (width - image.width * scale) / 2, (height - image.height * scale) / 2, image.width * scale, image.height * scale);
  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.9 });
  return upload(`${path}.webp`, blob, "image/webp");
}

export const uploadAvatar = (userId: string, file: File) => uploadPicture(userId, file, 256, 256);
export const uploadBanner = (userId: string, file: File) => uploadPicture(userId, file, 600, 240);

const ASSET_LIMITS = { emoji: 512 * 1024, sticker: 1024 * 1024, sound: 1024 * 1024 };

/** Emoji, sticker e suoni di un server. Immagini fisse ridotte; GIF e suoni così come sono. */
export async function uploadAsset(userId: string, kind: keyof typeof ASSET_LIMITS, file: File): Promise<string> {
  const path = `assets/${userId}/${crypto.randomUUID()}`;
  if (kind === "sound" || file.type === "image/gif") {
    if (kind === "sound" && !file.type.startsWith("audio/")) throw new Error("Serve un file audio.");
    if (file.size > ASSET_LIMITS[kind]) throw new Error(`File troppo grande: massimo ${ASSET_LIMITS[kind] / 1024} KB.`);
    const ext = file.name.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "");
    return upload(`${path}.${ext}`, file, BY_EXT[ext] ?? file.type);
  }
  const side = kind === "emoji" ? 128 : 320;
  const image = await createImageBitmap(file);
  const scale = Math.min(side / image.width, side / image.height);
  const canvas = new OffscreenCanvas(side, side);
  canvas.getContext("2d")!.drawImage(image, (side - image.width * scale) / 2, (side - image.height * scale) / 2, image.width * scale, image.height * scale);
  return upload(`${path}.webp`, await canvas.convertToBlob({ type: "image/webp", quality: 0.9 }), "image/webp");
}

/** Scarica come file: un link normale sostituirebbe l'app. */
export async function download(url: string, name: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("File non più disponibile");
  const href = URL.createObjectURL(await response.blob());
  Object.assign(document.createElement("a"), { href, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
