import { isTauri } from "@tauri-apps/api/core";
import { useState } from "react";
import { MUTE_KEY, OVERLAY_KEY } from "../services/ingame";
import { accelerator, keyLabel } from "../services/keys";
import { useApp } from "../stores/app";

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
  const [capturing, setCapturing] = useState(false);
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
          {voiceMode === "ptt" && (
            <button
              onClick={() => setCapturing(true)}
              onBlur={() => setCapturing(false)}
              onKeyDown={(e) => {
                if (!capturing) return;
                e.preventDefault();
                const key = accelerator(e.nativeEvent);
                if (key) useApp.setState({ pttKey: key });
                if (key || e.key === "Escape") setCapturing(false);
              }}
              className="mb-2 w-full rounded-lg border border-white/10 bg-black/40 py-1.5 text-xs hover:border-violet"
            >
              {capturing ? "Premi il tasto… (Esc annulla)" : `Tasto per parlare: ${keyLabel(pttKey)}`}
            </button>
          )}
          <Check label="Overlay in-game" option="overlay" />
          <p className="mb-3 text-[11px] text-zinc-500">
            In chiamata: {keyLabel(MUTE_KEY)} muta, {keyLabel(OVERLAY_KEY)} sposta l'overlay.
          </p>
        </>
      )}
    </>
  );
}
