import { ImagePlay } from "lucide-react";
import { useEffect, useState } from "react";
import { isGif } from "../services/links";
import { IconButton } from "./IconButton";

const KEY = import.meta.env.VITE_GIPHY_API_KEY;
interface Gif {
  id: string;
  title: string;
  images: { fixed_height_small: { url: string }; downsized: { url: string } };
}
// Giphy aggiunge parametri di tracciamento: si tiene solo il file.
const clean = (url: string) => url.split("?")[0]!;

function Panel({ onPick }: { onPick: (url: string) => void }) {
  const [query, setQuery] = useState("");
  const [list, setList] = useState<Gif[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!KEY) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      const q = query.trim();
      const params = new URLSearchParams({ api_key: KEY, limit: "24", rating: "pg-13", ...(q && { q }) });
      try {
        const response = await fetch(`https://api.giphy.com/v1/gifs/${q ? "search" : "trending"}?${params}`, { signal: abort.signal });
        if (!response.ok) throw new Error();
        setList((await response.json()).data);
        setError("");
      } catch {
        if (!abort.signal.aborted) setError("Giphy non risponde.");
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);

  const paste = () => {
    const url = clean(query.trim());
    if (isGif(url)) onPick(url);
    else setError("Serve il link diretto di una GIF di Giphy o Tenor (finisce con .gif).");
  };

  return (
    <span className="glass-raised block w-80 space-y-2 rounded-xl bg-slab/95! p-2">
      <input
        autoFocus
        value={query}
        aria-label={KEY ? "Cerca GIF" : "Link della GIF"}
        placeholder={KEY ? "Cerca su Giphy" : "Incolla il link di una GIF e premi Invio"}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && !KEY && paste()}
        className="w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm outline-none focus:border-violet"
      />
      {error && <span role="alert" className="block text-xs text-rose-400">{error}</span>}
      {KEY && (
        <>
          <span className="grid max-h-64 grid-cols-3 gap-1 overflow-y-auto">
            {list.map((g) => (
              <button key={g.id} type="button" aria-label={g.title || "GIF"} onClick={() => onPick(clean(g.images.downsized.url))}>
                <img src={g.images.fixed_height_small.url} alt="" className="h-20 w-full rounded-md object-cover" />
              </button>
            ))}
          </span>
          <span className="block text-right text-[10px] text-zinc-500">Powered by GIPHY</span>
        </>
      )}
    </span>
  );
}

export function GifPicker({ onPick }: { onPick: (url: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative flex" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <IconButton label="GIF" onClick={() => setOpen((v) => !v)}><ImagePlay size={17} /></IconButton>
      {open && (
        <>
          <span className="fixed inset-0" onClick={() => setOpen(false)} />
          <span className="absolute right-0 bottom-full z-30 pb-1">
            <Panel
              onPick={(url) => {
                setOpen(false);
                onPick(url);
              }}
            />
          </span>
        </>
      )}
    </span>
  );
}
