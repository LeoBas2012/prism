import { useCallback, useEffect, useState } from "react";
import { frameText, fromBetterDiscord, parseFrame, parseTheme, safeCss } from "../services/shop";
import { setLook, useApp } from "../stores/app";
import { useData } from "../stores/data";
import { applyItem, currentTheme, deleteItem, installItem, loadShop, publishFrame, publishTheme, type ShopItem, uninstallItem } from "../stores/shop";
import { filePick } from "./AuthScreen";
import { Avatar } from "./Avatar";

const input = "w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm outline-none focus:border-violet";
const button = "rounded-xl glass-button px-3 py-1.5 text-xs font-medium disabled:opacity-50";
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Preview({ item }: { item: ShopItem }) {
  const me = useData((s) => s.me);
  if (item.kind === "theme") {
    const t = parseTheme(item.data);
    return (
      <div className="h-14 rounded-lg border border-white/10" style={{ background: t ? `linear-gradient(135deg, ${t.from}, ${t.to})` : "#09090b" }}>
        {t && <span className="m-2 block size-3 rounded-full" style={{ background: t.accent }} />}
      </div>
    );
  }
  const f = parseFrame(item.data);
  return (
    <div className="grid h-14 place-items-center">
      <Avatar user={{ ...me, decoration: "", frame: f ? frameText(f.colors, f.spin) : "" }} size={40} />
    </div>
  );
}

function Card({ item, installed, busy, onUse, onRemove }: { item: ShopItem; installed: boolean; busy: boolean; onUse: () => void; onRemove: () => void }) {
  return (
    <li className="glass-raised flex flex-col gap-1.5 rounded-xl p-2.5">
      <Preview item={item} />
      <p className="truncate text-sm font-semibold">{item.name}</p>
      <p className="line-clamp-2 min-h-8 text-[0.6875rem] text-zinc-400">{item.description || (item.isPublic ? "" : "Importato da BetterDiscord, solo per te")}</p>
      <p className="text-[0.6875rem] text-zinc-500">
        {item.official ? "Prism" : item.mine ? "Tuo" : "Community"} · {item.installs} {item.installs === 1 ? "installazione" : "installazioni"}
      </p>
      <span className="flex gap-1.5">
        <button disabled={busy} onClick={onUse} className={`${button} flex-1`}>
          {installed ? "Usa" : "Installa e usa"}
        </button>
        {(installed || item.mine) && (
          <button disabled={busy} onClick={onRemove} className={`${button} text-zinc-400 hover:text-rose-300`} title={item.mine ? "Elimina dal negozio" : "Togli dalla libreria"}>
            {item.mine ? "Elimina" : "Togli"}
          </button>
        )}
      </span>
    </li>
  );
}

/** Colori e valori di una cornice nuova. */
function FrameMaker({ onDone }: { onDone: () => void }) {
  const [colors, setColors] = useState(["#8b5cf6", "#22d3ee"]);
  const [spin, setSpin] = useState(true);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const me = useData((s) => s.me);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <Avatar user={{ ...me, decoration: "", frame: frameText(colors, spin) }} size={44} />
        <span className="flex gap-1.5">
          {colors.map((c, i) => (
            <input key={i} type="color" aria-label={`Colore ${i + 1}`} value={c} onChange={(e) => setColors(colors.map((x, j) => (j === i ? e.target.value : x)))} className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
          ))}
          {colors.length < 4 && <button onClick={() => setColors([...colors, "#f472b6"])} className={button}>+</button>}
          {colors.length > 2 && <button onClick={() => setColors(colors.slice(0, -1))} className={button}>−</button>}
        </span>
        <label className="ml-auto flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={spin} onChange={(e) => setSpin(e.target.checked)} className="accent-violet" /> Gira
        </label>
      </div>
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Nome della cornice" aria-label="Nome della cornice" className={input} />
        <button
          disabled={name.trim().length < 2}
          onClick={() => publishFrame(name, "", colors, spin).then(() => (setName(""), setError(""), onDone()), (e) => setError(message(e)))}
          className={`${button} shrink-0`}
        >
          Pubblica
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

export function Shop() {
  const [kind, setKind] = useState<"theme" | "frame">("theme");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<{ items: ShopItem[]; installed: Set<string> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [importNote, setImportNote] = useState("");
  const css = useApp((s) => s.look.css);
  const [draft, setDraft] = useState(css);
  const [cssError, setCssError] = useState("");

  const reload = useCallback(() => loadShop().then(setData, (e) => setError(message(e))), []);
  useEffect(() => void reload(), [reload]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await reload();
    } catch (e) {
      setError(message(e));
    }
    setBusy(false);
  };

  const importFile = async (file: File) => {
    setImportNote("");
    if (file.size > 2_000_000) return setImportNote("File troppo grande.");
    const found = fromBetterDiscord(await file.text());
    if (!found) return setImportNote("Non trovo colori in questo tema. Funziona solo se li definisce come variabili (per esempio --brand-experiment e --background-primary).");
    await run(async () => {
      await publishTheme(found.name, found.author ? `Di ${found.author}, importato da BetterDiscord` : "", found.theme, false);
      const { items } = await loadShop();
      const added = items.find((i) => i.mine && !i.isPublic && i.name === found.name);
      if (added) await applyItem(added);
    });
    setImportNote(`Importato "${found.name}": di questo tema Prism usa solo i colori, il resto non ha senso in Prism.`);
  };

  const items = (data?.items ?? []).filter((i) => i.kind === kind && i.name.toLowerCase().includes(query.trim().toLowerCase()));
  const section = "mb-2 text-sm font-semibold";
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <span role="tablist" className="flex shrink-0 gap-1">
          {(["theme", "frame"] as const).map((k) => (
            <button key={k} role="tab" aria-selected={k === kind} onClick={() => setKind(k)} className={`${button} ${k === kind ? "ring-1 ring-white/60" : ""}`}>
              {k === "theme" ? "Temi" : "Cornici"}
            </button>
          ))}
        </span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cerca" aria-label="Cerca nel negozio" className={input} />
      </div>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      {data && items.length === 0 && <p className="text-sm text-zinc-400">Niente qui.</p>}
      <ul className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
        {items.map((it) => (
          <Card
            key={it.id}
            item={it}
            installed={data!.installed.has(it.id)}
            busy={busy}
            onUse={() => run(async () => (data!.installed.has(it.id) || (await installItem(it.id)), await applyItem(it)))}
            onRemove={() => run(() => (it.mine ? deleteItem(it.id) : uninstallItem(it.id)))}
          />
        ))}
      </ul>

      <div className="border-t border-white/10 pt-3">
        <p className={section}>{kind === "theme" ? "Pubblica il tema che stai usando" : "Crea una cornice"}</p>
        {kind === "theme" ? (
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Nome del tema" aria-label="Nome del tema" className={input} />
            <button disabled={busy || name.trim().length < 2} onClick={() => run(() => publishTheme(name, "", currentTheme()).then(() => setName("")))} className={`${button} shrink-0`}>
              Pubblica
            </button>
          </div>
        ) : (
          <FrameMaker onDone={reload} />
        )}
        <p className="mt-1 text-[0.6875rem] text-zinc-500">Un oggetto contiene solo colori e numeri. Lo vedono tutti; puoi eliminarlo quando vuoi.</p>
      </div>

      <div className="border-t border-white/10 pt-3">
        <p className={section}>Importa da BetterDiscord</p>
        <label className={filePick}>
          Scegli un file .theme.css
          <input type="file" accept=".css,text/css" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importFile(f); }} />
        </label>
        {importNote && <p role="status" className="mt-1 text-xs text-zinc-300">{importNote}</p>}
        <p className="mt-1 text-[0.6875rem] text-zinc-500">Il tema resta privato, solo per te. Prism ne prende i colori: gli altri stili parlano di elementi di Discord che qui non esistono.</p>
      </div>

      <div className="border-t border-white/10 pt-3">
        <p className={section}>CSS personalizzato (avanzato)</p>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} spellCheck={false} aria-label="CSS personalizzato" placeholder=":root { --glass: 1.2 }" className={`${input} resize-y font-mono text-xs`} />
        <span className="mt-1 flex items-center gap-2">
          <button
            onClick={() => {
              const ok = safeCss(draft);
              if (ok === null) return setCssError("CSS non accettato: niente url(), @import, @font-face, barre rovesciate o più di 20.000 caratteri.");
              setCssError("");
              setLook({ css: ok });
            }}
            className={button}
          >
            Applica
          </button>
          {css && (
            <button onClick={() => (setDraft(""), setCssError(""), setLook({ css: "" }))} className="text-xs text-zinc-400 hover:text-white">
              Rimuovi
            </button>
          )}
          {cssError && <span role="alert" className="text-xs text-rose-400">{cssError}</span>}
        </span>
      </div>
    </div>
  );
}
