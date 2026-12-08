/** Primo link da mostrare in anteprima: non nel codice, non i file e le GIF già mostrati. */
export function firstLink(content: string): string | null {
  const text = content.replace(/```[\s\S]*?```|\|\|[\s\S]+?\|\||`[^`]*`|!?\[[^\]]*\]\([^)]*\)/g, " ");
  const found = /https:\/\/[^\s<>()"']+/.exec(text)?.[0].replace(/[.,;:!?]+$/, "");
  return found && URL.canParse(found) ? found : null;
}

export function youtubeId(url: string): string | null {
  return /^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(url)?.[1] ?? null;
}

/** Le sole immagini esterne ammesse in chat: i server di Giphy e Tenor. */
export const isGif = (url: string) => /^https:\/\/(media\d*\.giphy\.com|i\.giphy\.com|media\d*\.tenor\.com)\/[\w\-./]+\.(gif|webp)$/.test(url);
