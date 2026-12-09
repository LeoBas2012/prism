import { isTauri } from "@tauri-apps/api/core";
import { must, supabase } from "./supabase";

/** Chiave pubblica per le notifiche web (la privata sta solo sul server). */
const VAPID_PUBLIC_KEY = "BOROBONF00guH4GTp97f42bciBVUzbcIS22jT31wyIGWK2K90eH2Zmj58G330-1qebl1djJHiVmhXbJi44i_tDg";

/** L'app installata ha le sue notifiche; sul web servono service worker e permessi (su iPhone, l'app aggiunta alla Home). */
export const pushSupported = () => !isTauri() && import.meta.env.PROD && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const key = () => Uint8Array.from(atob(VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export async function pushEnabled() {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  return !!(await (await navigator.serviceWorker.ready).pushManager.getSubscription());
}

export async function enablePush() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Permesso negato: abilita le notifiche nelle impostazioni del browser.");
  const registration = await navigator.serviceWorker.ready;
  const subscription = (await registration.pushManager.getSubscription()) ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key() }));
  const { endpoint, keys } = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  // Stesso indirizzo già salvato (magari da un altro account): si riscrive.
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  await must(supabase.from("push_subscriptions").insert({ endpoint, p256dh: keys.p256dh, auth: keys.auth }));
}

export async function disablePush() {
  const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (!subscription) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe();
}
