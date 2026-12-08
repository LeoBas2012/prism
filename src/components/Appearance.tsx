import { useState } from "react";
import { ACCENTS, type Accent, BACKGROUNDS, type Background, shrinkImage } from "../services/theme";
import { setWallpaper, useApp } from "../stores/app";

export function Appearance() {
  const { accent, glass, background, wallpaper, ambientGlow, toggle } = useApp();
  const [error, setError] = useState("");
  const choice = (selected: boolean) => `rounded-lg border py-1.5 text-xs ${selected ? "border-white" : "border-white/10 hover:border-white/40"}`;
  const pick = async (file: File) => {
    setError("");
    try {
      await setWallpaper(await shrinkImage(file));
    } catch {
      setError("Immagine non utilizzabile.");
    }
  };
  return (
    <>
      <div role="radiogroup" aria-label="Colore di accento" className="mb-3 flex items-center justify-between text-sm">
        Colore
        <span className="flex gap-1.5">
          {(Object.keys(ACCENTS) as Accent[]).map((key) => (
            <button
              key={key}
              role="radio"
              aria-checked={key === accent}
              aria-label={ACCENTS[key].label}
              title={ACCENTS[key].label}
              onClick={() => useApp.setState({ accent: key })}
              className={`size-5 rounded-full ${key === accent ? "ring-2 ring-white" : ""}`}
              style={{ background: ACCENTS[key].color }}
            />
          ))}
        </span>
      </div>
      <p className="mb-1 text-sm">Sfondo</p>
      <div role="radiogroup" aria-label="Sfondo" className="mb-2 grid grid-cols-3 gap-2">
        {(Object.keys(BACKGROUNDS) as Background[]).map((key) => (
          <button
            key={key}
            role="radio"
            aria-checked={key === background}
            onClick={() => useApp.setState({ background: key })}
            className={`${choice(key === background)} h-14`}
            style={{ background: BACKGROUNDS[key].css || "#09090b" }}
          >
            {BACKGROUNDS[key].label}
          </button>
        ))}
        {wallpaper && (
          <button
            role="radio"
            aria-checked={background === "image"}
            onClick={() => useApp.setState({ background: "image" })}
            className={`${choice(background === "image")} h-14 bg-cover bg-center`}
            style={{ backgroundImage: `url("${wallpaper}")` }}
          >
            La mia immagine
          </button>
        )}
      </div>
      <label className="mb-3 block cursor-pointer text-xs text-zinc-400 focus-within:text-white hover:text-white">
        Scegli un’immagine dal PC…
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void pick(file);
          }}
        />
      </label>
      {error && <p role="alert" className="mb-2 text-xs text-rose-400">{error}</p>}
      <label className="mb-2 flex items-center justify-between gap-3 text-sm">
        Vetro
        <input type="range" min={0} max={100} step={5} value={glass} onChange={(e) => useApp.setState({ glass: Number(e.target.value) })} className="w-32 accent-violet" />
      </label>
      <label className="flex items-center justify-between text-sm">
        Bagliori ambientali
        <input type="checkbox" checked={ambientGlow} onChange={() => toggle("ambientGlow")} className="accent-violet" />
      </label>
    </>
  );
}
