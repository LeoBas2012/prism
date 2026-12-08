import type { Event } from "./activity.ts";

/** Un video o una playlist da un link di YouTube o YouTube Music. */
export function youtubeLink(text: string): { video: string } | { list: string } | null {
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  if (url.protocol !== "https:" || (host !== "youtube.com" && host !== "youtu.be")) return null;
  const list = url.searchParams.get("list");
  if (url.pathname === "/playlist" && list && /^[\w-]{10,64}$/.test(list)) return { list };
  const video = host === "youtu.be" ? url.pathname.slice(1) : url.pathname === "/watch" ? url.searchParams.get("v") : /^\/(?:shorts|live)\/([^/]+)/.exec(url.pathname)?.[1];
  return video && /^[\w-]{11}$/.test(video) ? { video } : null;
}

export interface Track {
  id: number;
  title: string;
  video?: string;
  list?: string;
}

const seconds = (v: unknown) => (typeof v === "number" && v >= 0 && Number.isFinite(v) ? v : 0);

/** Coda e punto di riproduzione. `since` è l'ora (del server) a cui valeva `position`. */
export function watchState(events: Event[]) {
  const queue: Track[] = [];
  let current: number | null = null;
  let playing = false;
  let position = 0;
  let since = 0;
  let n = 0;
  const start = (id: number | null, at: number) => {
    current = id;
    playing = id !== null;
    position = 0;
    n = 0;
    since = at;
  };
  for (const { id, data: d, at = 0 } of events) {
    if (d.t === "add") {
      const video = typeof d.video === "string" && /^[\w-]{11}$/.test(d.video) ? d.video : undefined;
      const list = typeof d.list === "string" && /^[\w-]{10,64}$/.test(d.list) ? d.list : undefined;
      if (!video && !list) continue;
      queue.push({ id, video, list, title: typeof d.title === "string" ? d.title.slice(0, 150) : "Video" });
      if (current === null) start(id, at);
    }
    const index = queue.findIndex((t) => t.id === current);
    // Ogni comando dice a quale brano si riferisce: quelli arrivati tardi si ignorano.
    if ((d.t === "play" || d.t === "pause") && d.track === current) {
      playing = d.t === "play";
      position = seconds(d.at);
      n = seconds(d.n);
      since = at;
    }
    if (d.t === "ended" && d.track === current) start(queue[index + 1]?.id ?? null, at);
    if (d.t === "go" && queue.some((t) => t.id === d.track)) start(d.track as number, at);
    if (d.t === "remove") {
      const gone = queue.findIndex((t) => t.id === d.track);
      if (gone < 0) continue;
      queue.splice(gone, 1);
      if (d.track === current) start(queue[gone]?.id ?? null, at);
    }
  }
  return { queue, current: queue.find((t) => t.id === current) ?? null, playing, position, since, n };
}

/** A che secondo si dovrebbe essere adesso. */
export const expected = (s: { playing: boolean; position: number; since: number }, now: number) => s.position + (s.playing ? Math.max(0, now - s.since) / 1000 : 0);
