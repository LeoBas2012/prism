import { ListMusic, Maximize2, Minimize2, Pause, Play, SkipForward, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { supabase } from "../services/supabase";
import { expected, watchState, youtubeLink } from "../services/watch";
import { useWatch } from "../stores/watch";
import type { Message } from "../types";
import { serverNow, useActivity } from "./Activity";
import { IconButton } from "./IconButton";

const PLAYER = "https://www.youtube-nocookie.com";
const decode = (text: string) => text.replaceAll("&#39;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&");

/** Resta in un angolo mentre si usa il resto dell'app: la musica non si ferma. */
export function WatchPlayer() {
  const message = useWatch((s) => s.message);
  return message ? <Window key={message.id} message={message} /> : null;
}

function Window({ message }: { message: Message }) {
  const { row, events, error, act } = useActivity(message);
  const state = watchState(events);
  const track = state.current;
  const [small, setSmall] = useState(false);
  const [volume, setVolume] = useState(70);
  const [time, setTime] = useState({ at: 0, length: 0 });
  const frame = useRef<HTMLIFrameElement>(null);
  // Il lettore manda notizie di continuo: l'ascolto legge sempre lo stato più recente.
  const latest = useRef({ state, act, volume });
  latest.current = { state, act, volume };
  const sought = useRef(0);
  const info = useRef<{ currentTime?: number; duration?: number; playerState?: number; playlistIndex?: number }>({});

  const command = (func: string, ...args: unknown[]) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), PLAYER);

  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.origin !== PLAYER || e.source !== frame.current?.contentWindow || typeof e.data !== "string") return;
      const data = JSON.parse(e.data);
      if (data.event !== "infoDelivery" && data.event !== "initialDelivery") return;
      Object.assign(info.current, data.info);
      setTime({ at: info.current.currentTime ?? 0, length: info.current.duration ?? 0 });
    };
    // A orologio e non a messaggi: un lettore fermo non ne manda, e resterebbe fermo.
    const sync = () => {
      const { state, act } = latest.current;
      const { currentTime = 0, duration = 0, playerState, playlistIndex = 0 } = info.current;
      if (!state.current || playerState === undefined) return;
      if (state.current.list && playlistIndex !== state.n) {
        // La playlist è passata da sola al brano dopo: lo si dice a tutti.
        if (playlistIndex === state.n + 1 && serverNow() - state.since > 5000) void act({ t: "play", track: state.current.id, at: 0, n: playlistIndex });
        else command("playVideoAt", state.n);
        return;
      }
      if (playerState === 0 && currentTime > 0) {
        // Detto una volta: il prossimo avviso arriva dal lettore.
        info.current.playerState = undefined;
        return void act({ t: "ended", track: state.current.id });
      }
      const target = expected(state, serverNow());
      // 1 = in riproduzione, 3 = sta caricando.
      if (state.playing && playerState !== 1 && playerState !== 3) command("playVideo");
      if (!state.playing && playerState === 1) command("pauseVideo");
      // Ogni salto fa ripartire il caricamento: tra due si aspetta, di più se sta ancora caricando.
      if (Date.now() - sought.current > (playerState === 3 ? 10_000 : 5000) && duration && target < duration - 2 && Math.abs(currentTime - target) > 2.5) {
        sought.current = Date.now();
        command("seekTo", target, true);
      }
    };
    window.addEventListener("message", listen);
    const timer = setInterval(sync, 1000);
    return () => {
      window.removeEventListener("message", listen);
      clearInterval(timer);
    };
  }, []);

  // Pausa e salti decisi da altri arrivano subito, senza aspettare il lettore.
  useEffect(() => {
    command(state.playing ? "playVideo" : "pauseVideo");
    sought.current = Date.now();
    command("seekTo", expected(state, serverNow()), true);
  }, [state.since]);

  const hello = () => {
    info.current = {};
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1 }), PLAYER);
    setTimeout(() => {
      command("setVolume", latest.current.volume);
      if (!latest.current.state.playing) command("pauseVideo");
    }, 500);
  };

  // Da fermo vale la posizione condivisa: il lettore non sempre comunica quella nuova.
  const position = state.playing ? time.at : state.position;
  const control = (t: "play" | "pause", at = position) => track && void act({ t, track: track.id, at, n: state.n });
  const src =
    track &&
    `${PLAYER}/embed/${track.video ?? "videoseries"}?${new URLSearchParams({
      enablejsapi: "1",
      origin: location.origin,
      autoplay: "1",
      controls: "0",
      rel: "0",
      playsinline: "1",
      ...(track.list && { list: track.list, index: String(state.n) }),
    })}`;

  return (
    <section aria-label="YouTube insieme" className={`glass-raised fixed right-3 bottom-24 z-30 flex max-h-[calc(100dvh-8rem)] flex-col gap-2 rounded-2xl bg-slab/95! p-2 ${small ? "w-64" : "w-[min(28rem,calc(100vw-1.5rem))]"}`}>
      <header className="flex items-center gap-1">
        <ListMusic size={16} className="shrink-0 text-violet" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{track ? track.title : "Insieme"}</h2>
        <IconButton label={small ? "Ingrandisci il lettore" : "Rimpicciolisci il lettore"} onClick={() => setSmall((v) => !v)}>{small ? <Maximize2 size={14} /> : <Minimize2 size={14} />}</IconButton>
        <IconButton label="Chiudi il lettore" onClick={() => useWatch.setState({ message: null })}><X size={16} /></IconButton>
      </header>
      {src && (
        <iframe
          key={track.id}
          ref={frame}
          src={src}
          onLoad={hello}
          title="Lettore di YouTube"
          allow="autoplay; encrypted-media; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          className="aspect-video w-full shrink-0 rounded-lg bg-black"
        />
      )}
      {track && (
        <div className="flex items-center gap-2 text-xs">
          <IconButton label={state.playing ? "Pausa per tutti" : "Riprendi per tutti"} onClick={() => control(state.playing ? "pause" : "play")}>{state.playing ? <Pause size={16} /> : <Play size={16} />}</IconButton>
          {!small && (
            <input type="range" aria-label="Posizione per tutti" min={0} max={Math.max(1, Math.floor(time.length))} value={Math.floor(position)} onChange={(e) => control(state.playing ? "play" : "pause", Number(e.target.value))} className="min-w-0 flex-1 accent-violet" />
          )}
          <IconButton label="Brano successivo" onClick={() => void act(track.list ? { t: "play", track: track.id, at: 0, n: state.n + 1 } : { t: "ended", track: track.id })}><SkipForward size={16} /></IconButton>
          <input
            type="range"
            aria-label="Volume (solo per te)"
            min={0}
            max={100}
            value={volume}
            onChange={(e) => {
              setVolume(Number(e.target.value));
              command("setVolume", Number(e.target.value));
            }}
            className="ml-auto w-16 accent-violet"
          />
        </div>
      )}
      {!small && row && <Queue state={state} act={act} />}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </section>
  );
}

function Queue({ state, act }: { state: ReturnType<typeof watchState>; act: ReturnType<typeof useActivity>["act"] }) {
  const [text, setText] = useState("");
  const [results, setResults] = useState<{ video: string; title: string }[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (item: { video?: string; list?: string; title: string }) => {
    await act({ t: "add", ...item });
    setText("");
    setResults([]);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    setNote("");
    const link = youtubeLink(value);
    if (link) {
      const found = await supabase.functions.invoke<{ title?: string }>("youtube-search", { body: { url: value } });
      await add({ ...link, title: found.data?.title ?? ("list" in link ? "Playlist" : "Video di YouTube") });
    } else {
      const { data } = await supabase.functions.invoke<{ results?: typeof results; error?: string }>("youtube-search", { body: { q: value } });
      setResults(data?.results ?? []);
      setNote(data?.error ?? (data?.results?.length ? "" : "Nessun risultato."));
    }
    setBusy(false);
  };

  return (
    <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
      <form onSubmit={(e) => void submit(e)} className="flex gap-1.5">
        <input aria-label="Link o titolo" placeholder="Link di YouTube o titolo" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-sm" />
        <button disabled={busy} className="rounded-lg bg-indigo px-3 text-sm hover:bg-violet disabled:opacity-50">Aggiungi</button>
      </form>
      {note && <p role="status" className="text-xs text-zinc-400">{note}</p>}
      {results.map((r) => (
        <button key={r.video} onClick={() => void add({ video: r.video, title: decode(r.title) })} className="flex items-center gap-2 rounded-lg p-1 text-left text-xs hover:bg-white/10">
          <img src={`https://i.ytimg.com/vi/${r.video}/default.jpg`} alt="" className="h-8 w-14 rounded object-cover" />
          <span className="line-clamp-2">{decode(r.title)}</span>
        </button>
      ))}
      {state.queue.length > 0 && (
        <ol aria-label="Coda" className="text-xs">
          {state.queue.map((t) => (
            <li key={t.id} className="flex items-center gap-1">
              <button onClick={() => void act({ t: "go", track: t.id })} aria-current={t.id === state.current?.id} className="min-w-0 flex-1 truncate rounded px-1.5 py-1 text-left hover:bg-white/10 aria-current:text-violet">{t.title}</button>
              <button aria-label={`Togli ${t.title}`} onClick={() => void act({ t: "remove", track: t.id })} className="text-zinc-500 hover:text-rose-400"><X size={12} /></button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
