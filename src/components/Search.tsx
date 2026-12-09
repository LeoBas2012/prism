import { Search as SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { searchByMeaning } from "../stores/ai";
import { hasFilters, parseSearch } from "../services/searchQuery";
import { channelsOf, useCurrent } from "../stores/app";
import { useData } from "../stores/data";
import { searchMessages, useMessages } from "../stores/messages";
import type { Message } from "../types";
import { IconButton } from "./IconButton";
import { Results } from "./Pins";

/** "ciao da:marco ha:immagine in:generale prima:2026-12-31": i filtri si scrivono nel testo. */
export function Search({ channelId }: { channelId: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [list, setList] = useState<Message[] | null>(null);
  const [note, setNote] = useState("");
  const [meaning, setMeaning] = useState(false);
  const { server } = useCurrent();
  const users = useData((s) => s.users);

  useEffect(() => {
    setList(null);
    setNote("");
    const filters = parseSearch(query);
    // Per significato si cerca solo con Invio: ogni ricerca usa una richiesta a Gemini.
    if (!open || meaning || (filters.text.length < 2 && !hasFilters(filters))) return;
    // Nomi di persone e canali diventano id; se non esistono lo si dice invece di cercare "tutto".
    const author = filters.from ? Object.values(users).find((u) => u.name.toLowerCase() === filters.from!.toLowerCase()) : undefined;
    const target = filters.in ? channelsOf(server).find((c) => c.name.toLowerCase() === filters.in!.toLowerCase().replace(/^#/, "") && c.kind !== "voice") : undefined;
    if (filters.from && !author) return setNote(`Non conosco nessuno che si chiama "${filters.from}".`);
    if (filters.in && !target) return setNote(`Non trovo il canale "${filters.in}".`);
    let current = true;
    const timer = setTimeout(() => {
      searchMessages(target?.id ?? channelId, filters, author?.id).then(
        (next) => current && setList(next),
        (e) => useMessages.setState({ error: String(e) }),
      );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [open, query, channelId, server, users, meaning]);
  const byMeaning = () => {
    setList(null);
    setNote("");
    searchByMeaning(channelId, query).then(setList, (e) => setNote(e instanceof Error ? e.message : String(e)));
  };

  return (
    <span className="relative" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <IconButton label="Cerca nei messaggi" onClick={() => setOpen((v) => !v)}><SearchIcon size={16} /></IconButton>
      {open && (
        <Results
          list={list}
          empty="Nessun risultato."
          onClose={() => setOpen(false)}
          header={
            <>
              <input
                autoFocus
                value={query}
                aria-label="Testo da cercare"
                placeholder="Cerca in questa conversazione"
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && meaning && query.trim().length > 1 && byMeaning()}
                className="mb-1 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none focus:border-violet"
              />
              {channelId.startsWith("dm-") ? null : (
                <label className="mb-1 flex items-center gap-2 px-1 text-xs">
                  <input type="checkbox" checked={meaning} onChange={(e) => { setMeaning(e.target.checked); setList(null); }} className="accent-violet" />
                  Per significato (Gemini, premi Invio)
                </label>
              )}
              <p className="mb-1 px-1 text-[0.6875rem] text-zinc-500">Filtri: da:nome · in:canale · ha:immagine, link, file, video, audio · prima:2026-12-31 · dopo:2026-01-01</p>
              {note && <p role="status" className="px-1 pb-1 text-xs text-amber-300">{note}</p>}
            </>
          }
        />
      )}
    </span>
  );
}
