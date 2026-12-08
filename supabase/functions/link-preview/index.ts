// Metadati OpenGraph di un link. Passa dal server: il sito linkato non vede l'IP di chi legge.
import { createClient } from "npm:@supabase/supabase-js@2";
import { isPublicIp, meta } from "./parse.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

/** Solo https verso indirizzi pubblici, ricontrollando ogni reindirizzamento. */
// shortcut: fetch risolve di nuovo il DNS (rebinding possibile); accettabile finché la funzione non ha una rete privata accanto.
async function safeFetch(address: string): Promise<Response> {
  let url = new URL(address);
  for (let hop = 0; hop < 4; hop++) {
    if (url.protocol !== "https:" || url.port || url.username) throw new Error("URL non consentito");
    const host = url.hostname;
    const found = await Promise.allSettled([Deno.resolveDns(host, "A"), Deno.resolveDns(host, "AAAA")]);
    const ips = found.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    // Gli IP scritti a mano non si risolvono, quindi sono rifiutati.
    if (ips.length === 0 || !ips.every(isPublicIp)) throw new Error("Indirizzo non consentito");
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(5000), headers: { "User-Agent": "PrismLinkPreview/1.0" } });
    const next = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !next) return response;
    await response.body?.cancel();
    url = new URL(next, url);
  }
  throw new Error("Troppi reindirizzamenti");
}

/** Legge al massimo poco più di `limit` byte. */
async function read(response: Response, limit: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    chunks.push(chunk);
    if ((size += chunk.length) > limit) break;
  }
  return new Uint8Array(await new Blob(chunks as BlobPart[]).arrayBuffer());
}

/** L'immagine torna dentro la risposta: l'app non contatta il sito. */
async function inline(url: string): Promise<string | undefined> {
  const file = await safeFetch(url).catch(() => null);
  const type = file?.headers.get("content-type")?.split(";")[0] ?? "";
  if (!file?.ok || !/^image\/(png|jpeg|webp|gif)$/.test(type)) return void (await file?.body?.cancel());
  const bytes = await read(file, 400_000);
  if (bytes.length > 400_000) return;
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return `data:${type};base64,${btoa(binary)}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const authorization = req.headers.get("Authorization") ?? "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data: auth } = await supabase.auth.getUser(authorization.replace("Bearer ", ""));
  if (!auth.user) return reply({ error: "Non autenticato" }, 401);
  const { url } = await req.json().catch(() => ({}));
  try {
    const page = await safeFetch(String(url));
    if (!page.ok || !page.headers.get("content-type")?.includes("text/html")) {
      await page.body?.cancel();
      return reply({});
    }
    const found = meta(new TextDecoder().decode(await read(page, 300_000)));
    const image = found.image ? await inline(new URL(found.image, url).href).catch(() => undefined) : undefined;
    return reply({ title: found.title, description: found.description, image });
  } catch {
    return reply({});
  }
});
