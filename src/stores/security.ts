import { decrypt, encrypt, fromBackup, generateKeys, isEncrypted, type KeyPair, toBackup } from "../services/e2e";
import { must, supabase } from "../services/supabase";
import { useData } from "./data";

// ---- 2FA (app di autenticazione, TOTP)

/** Con la 2FA attiva, dopo la password serve il codice: finché non c'è, l'app resta chiusa. */
export async function needsMfa() {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

export async function verifyLoginCode(code: string) {
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp[0];
  if (!factor) throw new Error("Nessuna app di autenticazione collegata.");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
  if (error) throw new Error("Codice errato o scaduto.");
}

export async function mfaFactor() {
  const { data } = await supabase.auth.mfa.listFactors();
  return data?.totp[0] ?? null;
}

/** Inizia il collegamento: `qr` è un'immagine SVG da mostrare, `secret` il codice da scrivere a mano. */
export async function startEnroll() {
  // Un tentativo lasciato a metà blocca il successivo.
  const { data: old } = await supabase.auth.mfa.listFactors();
  for (const f of (old?.all ?? []).filter((x) => x.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Prism" });
  if (error) throw new Error(error.message);
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function finishEnroll(factorId: string, code: string) {
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
  if (error) throw new Error("Codice errato: riprova con quello che vedi ora nell'app.");
}

export async function disableMfa(factorId: string) {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw new Error(error.message);
}

// ---- Dispositivi

const deviceId = () => {
  let id = localStorage.getItem("prism.device");
  if (!id) localStorage.setItem("prism.device", (id = crypto.randomUUID()));
  return id;
};

function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Dispositivo";
  const app = "__TAURI_INTERNALS__" in window ? "App Prism" : /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${app} su ${os}`;
}

export const registerDevice = () => void supabase.rpc("touch_device", { did: deviceId(), lbl: deviceLabel() }).then(() => {}, () => {});

export interface Device { id: string; label: string; lastSeen: string; current: boolean }
export async function listDevices(): Promise<Device[]> {
  const rows = await must(supabase.from("devices").select("id, label, last_seen").order("last_seen", { ascending: false }));
  return rows.map((r) => ({ id: r.id, label: r.label, lastSeen: r.last_seen, current: r.id === deviceId() }));
}
export const forgetDevice = async (id: string) => void (await must(supabase.from("devices").delete().eq("id", id).select("id")));
/** Chiude la sessione su tutti gli altri dispositivi; questo resta collegato. */
export async function signOutOthers() {
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) throw new Error(error.message);
}

// ---- Chiavi API

export interface ApiKey { id: string; name: string; created_at: string; last_used: string | null }
export const listApiKeys = async () => (await must(supabase.from("api_tokens").select("id, name, created_at, last_used").order("created_at"))) as ApiKey[];
export const createApiKey = async (name: string) => (await must(supabase.rpc("create_api_token", { token_name: name }))) as string;
export const deleteApiKey = async (id: string) => void (await must(supabase.from("api_tokens").delete().eq("id", id).select("id")));

// ---- I miei dati

/** Tutto ciò che Prism ha di tuo, in un file JSON: profilo, messaggi, privati, amici, salvati. */
export async function exportMyData() {
  const me = useData.getState().me;
  const all = async (table: string, filter: (q: any) => any, cap = 20000) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const rows: unknown[] = [];
    for (let from = 0; from < cap; from += 1000) {
      const page = (await must(filter(supabase.from(table).select("*")).range(from, from + 999))) as unknown[];
      rows.push(...page);
      if (page.length < 1000) break;
    }
    return rows;
  };
  const data = {
    exportedAt: new Date().toISOString(),
    profile: (await must(supabase.from("profiles").select("*").eq("id", me.id).single())),
    messages: await all("messages", (q) => q.eq("author_id", me.id).order("created_at")),
    directMessages: await all("direct_messages", (q) => q.or(`author_id.eq.${me.id},recipient_id.eq.${me.id}`).order("created_at")),
    friendships: await all("friendships", (q) => q.or(`a.eq.${me.id},b.eq.${me.id}`)),
    bookmarks: await all("bookmarks", (q) => q),
    scheduled: await all("scheduled_messages", (q) => q),
    note: "I messaggi privati cifrati compaiono come testo cifrato (e2e1:…): si leggono solo con la tua chiave.",
  };
  const href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href, download: `prism-${me.name}-${new Date().toISOString().slice(0, 10)}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

// ---- Messaggi privati cifrati

const KEY = "prism.e2e.key";
const peerKeys = new Map<string, string | null>();

export const myKeys = (): KeyPair | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as KeyPair | null;
  } catch {
    return null;
  }
};

export async function enableE2e() {
  const keys = await generateKeys();
  await must(supabase.rpc("set_public_key", { k: keys.pub }));
  localStorage.setItem(KEY, JSON.stringify(keys));
}

/** Su un altro dispositivo: si incolla la chiave di backup. Deve coincidere con quella pubblicata. */
export async function importE2e(text: string) {
  const keys = fromBackup(text);
  if (!keys) throw new Error("Chiave non valida.");
  await must(supabase.rpc("set_public_key", { k: keys.pub }));
  localStorage.setItem(KEY, JSON.stringify(keys));
}

export const backupE2e = () => {
  const keys = myKeys();
  return keys ? toBackup(keys) : "";
};

export function disableE2e() {
  localStorage.removeItem(KEY);
}

async function peerKey(peerId: string) {
  // Una chiave mancante non si ricorda: l'altro potrebbe attivarla tra poco.
  if (!peerKeys.get(peerId)) peerKeys.set(peerId, (await must(supabase.from("profiles").select("public_key").eq("id", peerId).single())).public_key as string | null);
  return peerKeys.get(peerId) ?? null;
}

/** L'altro ha una chiave? (per mostrare il lucchetto) */
export const canEncryptTo = async (peerId: string) => !!myKeys() && !!(await peerKey(peerId).catch(() => null));

const flag = (peerId: string) => `prism.e2e.on.${peerId}`;
export const e2eOn = (peerId: string) => !!myKeys() && localStorage.getItem(flag(peerId)) === "1";
export const setE2eOn = (peerId: string, on: boolean) => (on ? localStorage.setItem(flag(peerId), "1") : localStorage.removeItem(flag(peerId)));

/** Cifra se la conversazione è cifrata, altrimenti lascia il testo com'è. */
export async function sealFor(peerId: string, text: string) {
  if (!e2eOn(peerId)) return text;
  const [keys, pub] = [myKeys()!, await peerKey(peerId)];
  if (!pub) throw new Error("Questa persona non ha ancora attivato la cifratura.");
  return encrypt(keys, pub, text);
}

/** Il testo in chiaro di un messaggio privato cifrato; `null` se non si riesce a leggere. */
export async function openFrom(peerId: string, text: string) {
  const keys = myKeys();
  const pub = await peerKey(peerId).catch(() => null);
  return keys && pub ? decrypt(keys, pub, text) : null;
}

export { isEncrypted };
