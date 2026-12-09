import { isTauri } from "@tauri-apps/api/core";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { channelsOf, currentChannel, useApp } from "../stores/app";
import { useData } from "../stores/data";
import { useMutes } from "../stores/notifications";
import { alertFor, preview } from "./alerts";
import { play } from "./sounds";

let lastSound = 0;

export async function incoming(channelId: string, authorId: string, content: string) {
  const { me } = useData.getState();
  if (me.status === "dnd") return;
  // Canale o conversazione silenziati: né suono né notifica.
  if (useMutes.getState().muted.includes(channelId)) return;
  const dm = channelId.startsWith("dm-");
  if (dm && useData.getState().friends[authorId] === "ignored") return;
  const { sound, notify } = alertFor({
    content,
    dm,
    open: currentChannel()?.id === channelId,
    focused: document.hasFocus(),
    myName: me.name,
  });
  // Una raffica di messaggi suona una volta sola.
  if (sound && !useApp.getState().deafened && Date.now() - lastSound > 1000) {
    lastSound = Date.now();
    play("message");
  }
  if (!notify || !isTauri()) return;
  if (!(await isPermissionGranted()) && (await requestPermission()) !== "granted") return;
  // Chi scrive per la prima volta non è ancora tra i profili caricati.
  if (!useData.getState().users[authorId]) await useData.getState().load();
  const { users, servers } = useData.getState();
  const name = users[authorId]?.name ?? "Prism";
  const channel = servers.flatMap(channelsOf).find((c) => c.id === channelId);
  sendNotification({ title: dm || !channel ? name : `${name} in #${channel.name}`, body: preview(content) });
}
