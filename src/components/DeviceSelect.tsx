import { useEffect, useState } from "react";
import { useApp } from "../stores/app";
import { useVoice } from "../stores/voice";

export function DeviceSelect({ kind, label }: { kind: "audioinput" | "audiooutput"; label: string }) {
  const selected = useApp((s) => (kind === "audioinput" ? s.micId : s.speakerId));
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    const load = () =>
      // "default" e "communications" sono doppioni: c'è già la voce predefinita.
      import("livekit-client").then(({ Room }) => Room.getLocalDevices(kind)).then(
        (list) => setDevices(list.filter((d) => d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications")),
        () => setDevices([]),
      );
    void load();
    navigator.mediaDevices.addEventListener("devicechange", load);
    return () => navigator.mediaDevices.removeEventListener("devicechange", load);
  }, [kind]);
  return (
    <label className="mb-3 block text-sm">
      {label}
      <select
        value={devices.some((d) => d.deviceId === selected) ? selected : ""}
        onChange={(e) => void useVoice.getState().setDevice(kind, e.target.value)}
        className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 text-xs"
      >
        <option value="">Predefinito di sistema</option>
        {devices.map((d) => (
          <option key={d.deviceId} value={d.deviceId}>{d.label || "Dispositivo senza nome"}</option>
        ))}
      </select>
    </label>
  );
}
