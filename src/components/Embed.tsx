import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Play } from "lucide-react";
import { useEffect, useState } from "react";
import { youtubeId } from "../services/links";
import { supabase } from "../services/supabase";

interface Preview {
  title?: string;
  description?: string;
  image?: string;
}

// Un link si chiede una volta sola per sessione.
const cache = new Map<string, Promise<Preview>>();
function preview(url: string) {
  let found = cache.get(url);
  if (!found) {
    found = supabase.functions.invoke<Preview>("link-preview", { body: { url } }).then((r) => r.data ?? {});
    cache.set(url, found);
  }
  return found;
}

const open = (url: string) => void (isTauri() ? openUrl(url) : window.open(url, "_blank", "noopener"));

export function Embed({ url }: { url: string }) {
  const video = youtubeId(url);
  const [data, setData] = useState<Preview>({});
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    // Per YouTube bastano miniatura e player, senza passare dal server.
    if (!video) void preview(url).then(setData);
  }, [url, video]);

  return (
    <div className="glass-raised mt-1 w-96 max-w-full overflow-hidden rounded-xl">
      {video &&
        (playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${video}?autoplay=1`}
            title="Video di YouTube"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="aspect-video w-full"
          />
        ) : (
          <button aria-label="Riproduci video" onClick={() => setPlaying(true)} className="relative block w-full">
            <img src={`https://i.ytimg.com/vi/${video}/hqdefault.jpg`} alt="" className="aspect-video w-full object-cover" />
            <span className="absolute inset-0 m-auto grid size-12 place-items-center rounded-full bg-black/60"><Play size={20} /></span>
          </button>
        ))}
      <button onClick={() => open(url)} title={url} className="block w-full px-3 py-2 text-left hover:bg-white/5">
        <span className="block text-[0.6875rem] text-zinc-500">{video ? "YouTube" : new URL(url).hostname}</span>
        <span className="line-clamp-2 text-sm font-semibold break-all text-cyan">{data.title ?? url}</span>
        {data.description && <span className="line-clamp-2 text-xs break-words text-zinc-400">{data.description}</span>}
        {data.image && <img src={data.image} alt="" className="mt-2 max-h-48 w-full rounded-lg object-cover" />}
      </button>
    </div>
  );
}
