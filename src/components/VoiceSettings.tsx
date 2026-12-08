import { isTauri } from "@tauri-apps/api/core";
import { useApp } from "../stores/app";
import { KeyCapture } from "./KeyCapture";

function Check({ label, option }: { label: string; option: "noiseSuppression" | "echoCancellation" | "overlay" }) {
  const checked = useApp((s) => s[option]);
  const toggle = useApp((s) => s.toggle);
  return (
    <label className="mb-2 flex items-center justify-between text-sm">
      {label}
      <input type="checkbox" checked={checked} onChange={() => toggle(option)} className="accent-violet" />
    </label>
  );
}

export function VoiceSettings() {
  const { voiceMode, pttKey } = useApp();
  return (
    <>
      <Check label="Soppressione rumore" option="noiseSuppression" />
      <Check label="Cancellazione eco" option="echoCancellation" />
      {/* Scorciatoie e overlay esistono solo nell'app installata. */}
      {isTauri() && (
        <>
          <label className="mb-2 block text-sm">
            Microfono in chiamata
            <select
              value={voiceMode}
              onChange={(e) => useApp.setState({ voiceMode: e.target.value as "voice" | "ptt" })}
              className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 text-xs"
            >
              <option value="voice">Attivazione vocale</option>
              <option value="ptt">Push-to-talk</option>
            </select>
          </label>
          {voiceMode === "ptt" && <KeyCapture label="Tasto per parlare" value={pttKey} onChange={(key) => useApp.setState({ pttKey: key })} />}
          <Check label="Overlay in-game" option="overlay" />
        </>
      )}
    </>
  );
}
