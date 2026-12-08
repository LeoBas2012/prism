import { supabase } from "./supabase";

const bucket = () => supabase.storage.from("attachments");
const PUBLIC = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/attachments/`;
export const MAX_FILE = 10 * 1024 * 1024;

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

/** Ritaglia al centro e riduce a 256px prima di caricare. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = new OffscreenCanvas(256, 256);
  canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.9 });
  return upload(`avatars/${userId}/${crypto.randomUUID()}.webp`, blob, "image/webp");
}

/** Scarica come file: un link normale sostituirebbe l'app. */
export async function download(url: string, name: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("File non più disponibile");
  const href = URL.createObjectURL(await response.blob());
  Object.assign(document.createElement("a"), { href, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
