import { resolveLang } from "../services/i18n";
import { must, supabase } from "../services/supabase";
import type { Message } from "../types";
import { useApp } from "./app";

interface Found { id: string; author_id: string; content: string; created_at: string; reason?: string }

async function call<T>(body: object): Promise<T> {
  const lang = resolveLang(useApp.getState().look.lang);
  const { data, error } = await supabase.functions.invoke<T & { error?: string }>("ai-tools", { body: { ...body, lang } });
  if (error) {
    // La funzione risponde con un messaggio in italiano anche con 4xx.
    const text = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(text?.error ?? "Gemini non risponde.");
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

/** Il riassunto di ciò che è successo nel canale da quando l'hai letto l'ultima volta. */
export const recap = (channelId: string) => call<{ text: string }>({ action: "recap", channelId }).then((r) => r.text);

const asMessage = (channelId: string) => (m: Found): Message => ({
  id: m.id, channelId, authorId: m.author_id, content: m.content, createdAt: Date.parse(m.created_at), editedAt: null, replyToId: null, reactions: [], pinned: false,
});

/** Cerca per significato nei 400 messaggi più recenti del canale. */
export const searchByMeaning = (channelId: string, query: string) =>
  call<{ results: Found[] }>({ action: "search", channelId, query }).then((r) => r.results.map(asMessage(channelId)));

export interface Flagged { message: Message; reason: string }
/** Suggerimenti per i moderatori sugli ultimi 100 messaggi: decide sempre una persona. */
export const checkChannel = (channelId: string) =>
  call<{ results: Found[] }>({ action: "moderate", channelId }).then((r) => r.results.map((m): Flagged => ({ message: asMessage(channelId)(m), reason: m.reason ?? "" })));

export async function deleteFlagged(id: string) {
  const rows = await must(supabase.from("messages").delete().eq("id", id).select("id"));
  if (rows.length === 0) throw new Error("Operazione non consentita");
}

/** Un avatar disegnato da Gemini, già in PNG 256×256 (l'SVG non lascia mai il disegno). */
export async function drawAvatar(prompt: string): Promise<File> {
  const { svg } = await call<{ svg: string }>({ action: "avatar", prompt });
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
    canvas.getContext("2d")!.drawImage(img, 0, 0, 256, 256);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
    if (!blob) throw new Error("Disegno non valido: riprova.");
    return new File([blob], "avatar.png", { type: "image/png" });
  } catch {
    throw new Error("Disegno non valido: riprova.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
