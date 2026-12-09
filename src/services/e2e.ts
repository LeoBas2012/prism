// Cifratura facoltativa dei messaggi privati: ECDH P-256 tra le due chiavi, poi AES-GCM.
// Il server vede solo il testo cifrato ("e2e1:iv:dati"). La chiave privata resta su questo dispositivo.
// shortcut: il segreto condiviso diventa chiave AES senza una KDF e senza chiavi che cambiano a ogni messaggio; upgrade: HKDF/ratchet.

export interface KeyPair { priv: JsonWebKey; pub: string }

const ALGO = { name: "ECDH", namedCurve: "P-256" } as const;
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const isEncrypted = (text: string) => text.startsWith("e2e1:");

export async function generateKeys(): Promise<KeyPair> {
  const pair = await crypto.subtle.generateKey(ALGO, true, ["deriveKey"]);
  const priv = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { priv, pub: b64(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))) };
}

async function sharedKey(mine: KeyPair, peerPub: string) {
  const priv = await crypto.subtle.importKey("jwk", mine.priv, ALGO, false, ["deriveKey"]);
  const pub = await crypto.subtle.importKey("raw", unb64(peerPub), ALGO, false, []);
  return crypto.subtle.deriveKey({ name: "ECDH", public: pub }, priv, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function encrypt(mine: KeyPair, peerPub: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await sharedKey(mine, peerPub), new TextEncoder().encode(text));
  return `e2e1:${b64(iv)}:${b64(new Uint8Array(data))}`;
}

/** `null` se la chiave non è quella giusta o il testo è stato alterato. */
export async function decrypt(mine: KeyPair, peerPub: string, text: string): Promise<string | null> {
  const [, iv, data] = text.split(":");
  if (!iv || !data) return null;
  try {
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await sharedKey(mine, peerPub), unb64(data)));
  } catch {
    return null;
  }
}

/** La chiave come testo da conservare (o importare su un altro dispositivo). */
export const toBackup = (k: KeyPair) => `prism-key:${btoa(JSON.stringify(k))}`;
export function fromBackup(text: string): KeyPair | null {
  try {
    const k = JSON.parse(atob(text.trim().replace(/^prism-key:/, ""))) as KeyPair;
    return k?.priv?.d && typeof k.pub === "string" ? k : null;
  } catch {
    return null;
  }
}
