import { ImagePlay } from "lucide-react";
import { useEffect, useState } from "react";
import { onScreen } from "../services/onScreen";
import { isGif } from "../services/links";
import { assetsFor } from "../stores/assets";
import { IconButton } from "./IconButton";

const KEY = import.meta.env.VITE_GIPHY_API_KEY;
interface Gif {
  id: string;
  title: string;
  images: Partial<Record<"fixed_height_small" | "fixed_height" | "downsized" | "original", { url?: string }>>;
}
// Giphy aggiunge parametri di tracciamento: si tiene solo il file.
const clean = (url: string) => url.split("?")[0]!;

type Tab = "gifs" | "stickers" | "server";
const TABS: Record<Tab, string> = { gifs: "GIF", stickers: "Sticker", server: "Dei server" };

/** `onPick` riceve il Markdown da inviare. */
function Panel({ onPick }: { onPick: (markdown: string) => void }) {
  const [tab, setTab] = useState<Tab>(KEY ? "gifs" : "server");
  const [query, setQuery] = useState("");
  const [list, setList] = useState<Gif[]>([]);
  const [error, setError] = useState("");
  const online = tab !== "server";

  useEffect(() => {
    setList([]);
    setError("");
    if (!KEY || !online) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      const q = query.trim();
      const params = new URLSearchParams({ api_key: KEY, limit: "24", rating: "pg-13", ...(q && { q }) });
      try {
        const response = await fetch(`https://api.giphy.com/v1/${tab}/${q ? "search" : "trending"}?${params}`, { signal: abort.signal });
        if (!response.ok) throw new Error();
        setList((await response.json()).data);
      } catch {
        if (!abort.signal.aborted) setError("Giphy non risponde.");
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, tab, online]);

  const paste = () => {
    const url = clean(query.trim());
    if (isGif(url)) onPick(`![gif](${url})`);
    else setError("Serve il link diretto di una GIF di Giphy o Tenor (finisce con .gif).");
  };
  const mine = assetsFor("sticker").filter((a) => a.name.includes(query.trim().toLowerCase()));
  const send = (url: string, name: string) => onPick(tab === "gifs" ? `![gif](${url})` : `![sticker:${name.replace(/[\[\]()]/g, "")}](${url})`);
  // Giphy non manda sempre tutte le versioni: si prende la prima che c'è.
  const found = list.flatMap(({ id, title, images }) => {
    const url = images.downsized?.url || images.fixed_height?.url || images.original?.url;
    return url ? [{ id, name: title || "GIF", thumb: images.fixed_height_small?.url || url, url: clean(url) }] : [];
  });
  const shown = online ? found : mine.map((a) => ({ id: a.id, name: a.name, thumb: a.url, url: a.url }));

  return (
    <span className="glass-raised block w-80 space-y-2 rounded-xl bg-slab/95! p-2">
      <span role="tablist" className="flex gap-1">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={k === tab} onClick={() => setTab(k)} className={`flex-1 rounded-lg py-1 text-xs ${k === tab ? "bg-violet/30" : "text-zinc-400 hover:bg-white/10"}`}>
            {TABS[k]}
          </button>
        ))}
      </span>
      <input
        autoFocus
        value={query}
        aria-label="Cerca"
        placeholder={!online ? "Cerca tra i tuoi sticker" : KEY ? "Cerca su Giphy" : "Incolla il link di una GIF e premi Invio"}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && online && !KEY && paste()}
        className="w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm outline-none focus:border-violet"
      />
      {error && <span role="alert" className="block text-xs text-rose-400">{error}</span>}
      <span className="grid h-64 auto-rows-min grid-cols-3 gap-1 overflow-y-auto">
        {shown.map((g) => (
          <button key={g.id} type="button" aria-label={g.name} title={g.name} onClick={() => send(g.url, g.name)} className="rounded-md hover:bg-white/10">
            <img src={g.thumb} alt="" className={`h-20 w-full rounded-md ${tab === "gifs" ? "object-cover" : "object-contain"}`} />
          </button>
        ))}
        {!online && mine.length === 0 && <span className="col-span-3 text-xs text-zinc-400">Nessuno sticker: si aggiungono dalle opzioni del server.</span>}
      </span>
      {online && KEY && <span className="block text-right text-[0.625rem] text-zinc-500">Powered by GIPHY</span>}
    </span>
  );
}

export function GifPicker({ onPick }: { onPick: (markdown: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative flex" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <IconButton label="GIF e sticker" onClick={() => setOpen((v) => !v)}><ImagePlay size={18} /></IconButton>
      {open && (
        <>
          <span className="fixed inset-0" onClick={() => setOpen(false)} />
          <span ref={onScreen} className="absolute right-0 bottom-full z-30 pb-1">
            <Panel
              onPick={(markdown) => {
                setOpen(false);
                onPick(markdown);
              }}
            />
          </span>
        </>
      )}
    </span>
  );
}
