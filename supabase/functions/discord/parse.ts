// Dai canali di Discord a quelli di Prism. Le categorie si saltano, gli annunci diventano canali community.
export interface Item {
  name: string;
  kind: "text" | "voice" | "forum";
  community: boolean;
}

// 0 testo, 2 vocale, 5 annunci, 13 palco, 15 forum, 16 media.
const KINDS: Record<number, Pick<Item, "kind" | "community">> = {
  0: { kind: "text", community: false },
  5: { kind: "text", community: true },
  2: { kind: "voice", community: false },
  13: { kind: "voice", community: false },
  15: { kind: "forum", community: false },
  16: { kind: "forum", community: false },
};

export function channelsIn(raw: unknown): Item[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c) => c && typeof c.name === "string" && c.type in KINDS && c.name.trim())
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .slice(0, 100)
    .map((c) => ({ name: c.name.trim().slice(0, 50), ...KINDS[c.type]! }));
}

/** L'immagine del server sul CDN di Discord; le GIF animate hanno l'hash che comincia per "a_". */
export const iconUrl = (id: string, hash: string) => `https://cdn.discordapp.com/icons/${id}/${hash}.${hash.startsWith("a_") ? "gif" : "png"}?size=256`;
