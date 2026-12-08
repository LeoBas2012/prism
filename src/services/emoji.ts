export interface Emoji {
  name: string;
  url: string;
}

/** `:nome:` diventa l'immagine, tranne dentro il codice. */
export function expandEmoji(text: string, emojis: Emoji[]): string {
  return text
    .split(/(```[\s\S]*?```|`[^`]*`)/)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(/:([a-z0-9_]{2,32}):/g, (typed, name: string) => {
            const found = emojis.find((e) => e.name === name);
            return found ? `![${typed}](${found.url})` : typed;
          }),
    )
    .join("");
}

/** Una reazione personalizzata è salvata come `:nome:indirizzo`. */
export const customReaction = (value: string): Emoji | null => {
  const match = /^:([a-z0-9_]{2,32}):(https:\/\/.+)$/.exec(value);
  return match ? { name: match[1]!, url: match[2]! } : null;
};

/** Nome accettato dal database, ricavato da quello del file. */
export const assetName = (raw: string) =>
  raw.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32);
