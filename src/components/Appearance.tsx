import { ACCENTS, type Accent } from "../services/theme";
import { useApp } from "../stores/app";

export function Appearance() {
  const { accent, glass } = useApp();
  return (
    <>
      <div role="radiogroup" aria-label="Colore di accento" className="mb-2 flex items-center justify-between text-sm">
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
      <label className="mb-2 flex items-center justify-between gap-3 text-sm">
        Vetro
        <input type="range" min={0} max={100} step={5} value={glass} onChange={(e) => useApp.setState({ glass: Number(e.target.value) })} className="w-32 accent-violet" />
      </label>
    </>
  );
}
