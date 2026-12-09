import { filePick } from "./AuthScreen";
import { useState } from "react";
import { ACCENTS, type Accent, BACKGROUNDS, type Background, shrinkImage, THEMES } from "../services/theme";
import { setLook, setWallpaper, useApp } from "../stores/app";

export function Appearance() {
  const { accent, glass, background, wallpaper, ambientGlow, toggle, look } = useApp();
  const swatch = "h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0";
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
              aria-checked={key === accent && !look.customAccent}
              aria-label={ACCENTS[key].label}
              title={ACCENTS[key].label}
              onClick={() => {
                useApp.setState({ accent: key });
                setLook({ customAccent: "" });
              }}
              className={`size-5 rounded-full ${key === accent && !look.customAccent ? "ring-2 ring-white" : ""}`}
              style={{ background: ACCENTS[key].color }}
            />
          ))}
          <input type="color" aria-label="Un colore tuo" title="Un colore tuo" value={look.customAccent || ACCENTS[accent].color} onChange={(e) => setLook({ customAccent: e.target.value })} className={swatch} />
        </span>
      </div>
      <div className="mb-3 flex items-center justify-between text-sm">
        Tinta dei pannelli
        <span className="flex items-center gap-2">
          {look.tint && (
            <button onClick={() => setLook({ tint: "" })} className="text-xs text-zinc-400 hover:text-white">
              Togli
            </button>
          )}
          <input type="color" aria-label="Tinta dei pannelli" value={look.tint || "#3f3f46"} onChange={(e) => setLook({ tint: e.target.value })} className={swatch} />
        </span>
      </div>
      <p className="mb-1 text-sm">Sfondo</p>
      <div role="radiogroup" aria-label="Sfondo" className="mb-2 grid grid-cols-3 gap-2">
        {(Object.keys(BACKGROUNDS) as Background[]).map((key) => (
          <button
            key={key}
            role="radio"
            aria-checked={key === background}
            onClick={() => {
              const theme = THEMES[key];
              useApp.setState({ background: key, ...(theme && { glass: theme.glass }) });
              if (theme) setLook({ tint: theme.tint });
            }}
            className={`${choice(key === background)} h-14`}
            style={{ background: BACKGROUNDS[key].css || "#09090b" }}
          >
            {BACKGROUNDS[key].label}
          </button>
        ))}
        <button
          role="radio"
          aria-checked={background === "custom"}
          onClick={() => useApp.setState({ background: "custom" })}
          className={`${choice(background === "custom")} h-14`}
          style={{ background: `linear-gradient(135deg, ${look.gradientFrom}, ${look.gradientTo})` }}
        >
          Il mio gradiente
        </button>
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
      <div className="mb-2 flex items-center justify-between text-sm">
        Gradiente tuo
        <span className="flex gap-2">
          {(["gradientFrom", "gradientTo"] as const).map((k, i) => (
            <input
              key={k}
              type="color"
              aria-label={`Colore ${i + 1} del gradiente`}
              value={look[k]}
              onChange={(e) => {
                setLook({ [k]: e.target.value });
                useApp.setState({ background: "custom" });
              }}
              className={swatch}
            />
          ))}
        </span>
      </div>
      <label className={`${filePick} mb-3`}>
        Scegli un’immagine dal PC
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
