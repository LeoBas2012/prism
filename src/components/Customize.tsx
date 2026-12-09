import { filePick } from "./AuthScreen";
import { type ReactNode, useEffect, useState } from "react";
import { LANGS } from "../services/i18n";
import { FONTS, type Look, SOUND_GROUPS, usableShortcut, WAVES } from "../services/look";
import { disablePush, enablePush, pushEnabled, pushSupported } from "../services/push";
import { play } from "../services/sounds";
import { loadQuiet, type Quiet, saveQuiet } from "../stores/notifications";
import { resetLook, setCustomSound, setLook, useApp } from "../stores/app";
import { KeyCapture } from "./KeyCapture";

const select = "rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 text-xs";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-3 flex items-center justify-between gap-3 text-sm">
      {label}
      {children}
    </label>
  );
}

function Slider({ label, option, min, max, step, unit }: { label: string; option: "fontSize" | "radius" | "sidebarWidth" | "volume" | "boardVolume"; min: number; max: number; step: number; unit: string }) {
  const value = useApp((s) => s.look[option]);
  return (
    <Row label={label}>
      <span className="flex items-center gap-2">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => setLook({ [option]: Number(e.target.value) })} className="w-32 accent-violet" />
        <span className="w-12 text-right text-xs text-zinc-400 tabular-nums">
          {value}
          {unit}
        </span>
      </span>
    </Row>
  );
}

function Toggle({ label, option }: { label: string; option: "compact" | "squareAvatars" | "sidebarRight" | "animations" }) {
  const value = useApp((s) => s.look[option]);
  return (
    <Row label={label}>
      <input type="checkbox" checked={value} onChange={() => setLook({ [option]: !value })} className="accent-violet" />
    </Row>
  );
}

export function InterfaceSettings() {
  const font = useApp((s) => s.look.font);
  const lang = useApp((s) => s.look.lang);
  return (
    <>
      <Row label="Lingua">
        <select value={lang} onChange={(e) => setLook({ lang: e.target.value })} className={select}>
          <option value="auto">Automatica</option>
          {Object.entries(LANGS).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Carattere">
        <select value={font} onChange={(e) => setLook({ font: e.target.value as Look["font"] })} className={select}>
          {Object.entries(FONTS).map(([key, f]) => (
            <option key={key} value={key}>
              {f.label}
            </option>
          ))}
        </select>
      </Row>
      <Slider label="Grandezza del testo" option="fontSize" min={13} max={20} step={1} unit="px" />
      <Slider label="Angoli arrotondati" option="radius" min={0} max={200} step={10} unit="%" />
      <Slider label="Larghezza lista canali" option="sidebarWidth" min={12} max={24} step={1} unit="" />
      <Toggle label="Messaggi compatti" option="compact" />
      <Toggle label="Avatar squadrati" option="squareAvatars" />
      <Toggle label="Server e canali a destra" option="sidebarRight" />
      <Toggle label="Animazioni" option="animations" />
      <button onClick={resetLook} className="mt-2 rounded-lg border border-white/10 px-3 py-1.5 text-xs hover:border-violet">
        Ripristina l’aspetto originale
      </button>
    </>
  );
}

function OwnSound({ name, label }: { name: "message" | "ring"; label: string }) {
  const own = useApp((s) => !!s.customSounds[name]);
  const [error, setError] = useState("");
  const save = (data: string) =>
    setCustomSound(name, data).then(
      () => setError(""),
      () => setError("Non salvato."),
    );
  const pick = (file: File) => {
    if (!file.type.startsWith("audio/") || file.size > 700 * 1024) return setError("Serve un file audio fino a 700 KB.");
    const reader = new FileReader();
    reader.onload = () => void save(reader.result as string);
    reader.readAsDataURL(file);
  };
  return (
    <div className="mb-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        {label}
        <span className="flex items-center gap-2">
          <label className={filePick}>
            {own ? "Cambia file" : "Usa un tuo file"}
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) pick(file);
              }}
            />
          </label>
          {own && (
            <button onClick={() => void save("")} className="text-xs text-zinc-400 hover:text-rose-300">
              Togli
            </button>
          )}
          <button onClick={() => play(name)} className="text-xs text-zinc-400 hover:text-white">
            Prova
          </button>
        </span>
      </div>
      {error && (
        <p role="alert" className="text-xs text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}

export function SoundSettings() {
  const sounds = useApp((s) => s.sounds);
  const toggle = useApp((s) => s.toggle);
  const wave = useApp((s) => s.look.wave);
  const muted = useApp((s) => s.look.muted);
  return (
    <>
      <Row label="Suoni">
        <input type="checkbox" checked={sounds} onChange={() => toggle("sounds")} className="accent-violet" />
      </Row>
      <Slider label="Volume della soundboard" option="boardVolume" min={0} max={100} step={5} unit="%" />
      {sounds && (
        <>
          <Slider label="Volume" option="volume" min={0} max={100} step={5} unit="%" />
          <Row label="Stile">
            <select
              value={wave}
              onChange={(e) => {
                setLook({ wave: e.target.value as Look["wave"] });
                play("join");
              }}
              className={select}
            >
              {Object.entries(WAVES).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </Row>
          {(Object.keys(SOUND_GROUPS) as (keyof typeof SOUND_GROUPS)[]).map((group) => (
            <Row key={group} label={SOUND_GROUPS[group]}>
              <input
                type="checkbox"
                checked={!muted.includes(group)}
                onChange={() => setLook({ muted: muted.includes(group) ? muted.filter((g) => g !== group) : [...muted, group] })}
                className="accent-violet"
              />
            </Row>
          ))}
          <OwnSound name="message" label="Suono dei messaggi" />
          <OwnSound name="ring" label="Suoneria" />
        </>
      )}
      <PushSettings />
      <p className="text-[0.6875rem] text-zinc-500">Con lo stato "Non disturbare" non arrivano né suoni né notifiche.</p>
    </>
  );
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);

/** Notifiche push sul web (menzioni e messaggi privati) e ore di silenzio. */
function PushSettings() {
  const [on, setOn] = useState(false);
  const [quiet, setQuiet] = useState<Quiet>({ from: null, to: null });
  const [error, setError] = useState("");
  const supported = pushSupported();
  useEffect(() => {
    if (!supported) return;
    void pushEnabled().then(setOn);
    void loadQuiet().then(setQuiet, () => {});
  }, [supported]);
  if (!supported) return null;
  const run = (op: () => Promise<unknown>) => op().then(() => setError(""), (e) => setError(e instanceof Error ? e.message : String(e)));
  const save = (next: Quiet) => {
    setQuiet(next);
    void run(() => saveQuiet(next));
  };
  return (
    <div className="my-3 space-y-2 border-t border-white/10 pt-3">
      <Row label="Notifiche push">
        <input type="checkbox" checked={on} onChange={(e) => void run(async () => { await (e.target.checked ? enablePush() : disablePush()); setOn(e.target.checked); })} className="accent-violet" />
      </Row>
      <p className="text-[0.6875rem] text-zinc-500">Ti avvisano di menzioni e messaggi privati anche con l’app chiusa. Su iPhone serve l’app aggiunta alla Home.</p>
      <Row label="Ore di silenzio">
        <span className="flex items-center gap-1 text-xs">
          <select aria-label="Dalle ore" value={quiet.from ?? ""} onChange={(e) => save(e.target.value === "" ? { from: null, to: null } : { from: Number(e.target.value), to: quiet.to ?? (Number(e.target.value) + 8) % 24 })} className={select}>
            <option value="">Nessuna</option>
            {HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
          {quiet.from !== null && (
            <>
              –
              <select aria-label="Alle ore" value={quiet.to ?? 0} onChange={(e) => save({ from: quiet.from, to: Number(e.target.value) })} className={select}>
                {HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
              </select>
            </>
          )}
        </span>
      </Row>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

const SHORTCUTS = { muteKey: "Microfono", deafenKey: "Audio", overlayKey: "Sposta overlay" } as const;
const OPTIONS = Object.keys(SHORTCUTS) as (keyof typeof SHORTCUTS)[];

export function ShortcutSettings() {
  const look = useApp((s) => s.look);
  const voiceMode = useApp((s) => s.voiceMode);
  const pttKey = useApp((s) => s.pttKey);
  const [error, setError] = useState("");
  const set = (option: keyof typeof SHORTCUTS, key: string) => {
    const taken = [...OPTIONS.filter((k) => k !== option).map((k) => look[k]), voiceMode === "ptt" ? pttKey : ""];
    if (!usableShortcut(key)) return setError("Usa Ctrl o Alt insieme a un tasto, oppure un tasto F.");
    if (taken.includes(key)) return setError("Questa combinazione è già in uso.");
    setError("");
    setLook({ [option]: key });
  };
  return (
    <>
      <p className="mb-3 text-xs text-zinc-400">Valgono nell’app installata, durante le chiamate, anche mentre giochi.</p>
      {OPTIONS.map((k) => (
        <KeyCapture key={k} label={SHORTCUTS[k]} value={look[k]} onChange={(key) => set(k, key)} />
      ))}
      {error && (
        <p role="alert" className="text-xs text-rose-400">
          {error}
        </p>
      )}
      <p className="mt-3 text-xs text-zinc-500">Ricerca rapida: Ctrl K. Il tasto per parlare si sceglie in "Voce e audio".</p>
    </>
  );
}
