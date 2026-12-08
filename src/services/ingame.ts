// Ciò che serve mentre si gioca: scorciatoie globali e overlay. Attivo solo durante una chiamata.
import { isTauri } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { register, unregisterAll } from "@tauri-apps/plugin-global-shortcut";
import { channelsOf, useApp } from "../stores/app";
import { useData } from "../stores/data";
import { useVoice } from "../stores/voice";
import { asMember } from "./roles";

export const OVERLAY = "voice-overlay";

let unlocked = false;
let wanted = "";
let queue = Promise.resolve();

async function shortcuts(ptt: string | null, active: boolean) {
  await unregisterAll();
  if (!active) return;
  const bind = (key: string, run: (down: boolean) => void) =>
    register(key, (e) => run(e.state === "Pressed")).catch(() =>
      useVoice.setState({ error: `Scorciatoia ${key} non disponibile: la usa un altro programma.` }),
    );
  const { muteKey, deafenKey, overlayKey } = useApp.getState().look;
  await bind(muteKey, (down) => down && useApp.getState().toggle("muted"));
  await bind(deafenKey, (down) => down && useApp.getState().toggle("deafened"));
  await bind(overlayKey, (down) => {
    if (!down) return;
    unlocked = !unlocked;
    void overlay();
  });
  if (ptt) await bind(ptt, (talking) => useVoice.setState({ talking }));
}

/** Mostra o nasconde l'overlay e gli manda chi è in chiamata. */
async function overlay() {
  const window = await WebviewWindow.getByLabel(OVERLAY);
  if (!window) return;
  const { connected, people, speaking, silent } = useVoice.getState();
  if (!connected || !useApp.getState().overlay) {
    unlocked = false;
    return window.hide();
  }
  const { users, servers } = useData.getState();
  const server = servers.find((s) => channelsOf(s).some((c) => c.id === useVoice.getState().channelId));
  await emitTo(OVERLAY, "overlay-state", {
    unlocked,
    accent: useApp.getState().accent,
    customAccent: useApp.getState().look.customAccent,
    people: people.map((id) => ({
      id,
      user: server && users[id] ? asMember(server, users[id]) : (users[id] ?? { id, name: "Utente", color: "#71717a" }),
      speaking: speaking.includes(id),
      muted: silent.includes(id),
    })),
  });
  await window.setIgnoreCursorEvents(!unlocked);
  if (await window.isVisible()) return;
  await window.show();
  // Mostrando di nuovo la finestra, Windows la rimette nella barra delle applicazioni.
  await window.setSkipTaskbar(true);
}

function sync() {
  const { connected } = useVoice.getState();
  const { voiceMode, pttKey } = useApp.getState();
  const ptt = voiceMode === "ptt" ? pttKey : null;
  const { muteKey, deafenKey, overlayKey } = useApp.getState().look;
  const next = `${connected}|${ptt}|${muteKey}|${deafenKey}|${overlayKey}`;
  if (next !== wanted) {
    wanted = next;
    useVoice.setState({ talking: false });
    // In coda: entrare e uscire in fretta non deve incrociare registrazioni.
    queue = queue.then(() => shortcuts(ptt, connected)).catch(() => {});
  }
  void overlay();
}

if (isTauri()) {
  // Dopo un ricaricamento restano registrate quelle vecchie.
  queue = unregisterAll().catch(() => {});
  useVoice.subscribe((s, prev) => {
    if (s.connected !== prev.connected || s.people !== prev.people || s.speaking !== prev.speaking || s.silent !== prev.silent) sync();
  });
  useApp.subscribe((s, prev) => {
    if (s.voiceMode !== prev.voiceMode || s.pttKey !== prev.pttKey || s.overlay !== prev.overlay || s.accent !== prev.accent || s.look !== prev.look) sync();
  });
  void listen("overlay-ready", () => void overlay());
}
