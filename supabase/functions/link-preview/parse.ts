/** Indirizzo raggiungibile da internet (non rete locale, loopback o metadati cloud). */
export function isPublicIp(ip: string): boolean {
  // IPv6: solo lo spazio globale 2000::/3.
  if (ip.includes(":")) return /^[23][0-9a-f]{3}:/i.test(ip);
  const [a = 0, b = 0] = ip.split(".").map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19)));
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
    const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });

export function meta(html: string) {
  const tags: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    const key = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const value = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (key && value) tags[key] ??= decode(value[1] ?? value[2] ?? "");
  }
  const title = tags["og:title"] ?? decode(/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? "");
  return {
    title: title.slice(0, 200) || undefined,
    description: (tags["og:description"] ?? tags.description)?.slice(0, 300),
    image: tags["og:image"],
  };
}
