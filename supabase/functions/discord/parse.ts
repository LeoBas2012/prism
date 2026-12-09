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

/** Il codice di un link d'invito (discord.gg/xxx, discord.com/invite/xxx) o il codice da solo. */
export function inviteCode(text: unknown): string | null {
  return /^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)?([\w-]{2,32})\/?$/.exec(String(text ?? "").trim())?.[1] ?? null;
}

/** Senza il bot non si sa quali canali ci siano: un server di partenza come quello normale. */
export const BASIC: Item[] = [
  { name: "generale", kind: "text", community: false },
  { name: "Lounge", kind: "voice", community: false },
];

/** Senza bot: il canale dell'invito (testo) e i vocali del widget pubblico, se il server lo ha attivo. Per il resto si parte da un testuale e un vocale. */
export function publicChannels(invited: unknown, widget: unknown): Item[] {
  const voice = Array.isArray((widget as { channels?: unknown })?.channels)
    ? channelsIn((widget as { channels: object[] }).channels.map((c) => ({ ...c, type: 2 })))
    : [];
  const items = [...channelsIn([invited]), ...voice].filter((c, i, all) => all.findIndex((o) => o.name === c.name && o.kind === c.kind) === i);
  return [...(items.some((c) => c.kind === "text") ? [] : [BASIC[0]!]), ...items, ...(items.some((c) => c.kind === "voice") ? [] : [BASIC[1]!])];
}
