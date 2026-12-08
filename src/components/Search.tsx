import { Search as SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { searchMessages, useMessages } from "../stores/messages";
import type { Message } from "../types";
import { IconButton } from "./IconButton";
import { Results } from "./Pins";

export function Search({ channelId }: { channelId: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [list, setList] = useState<Message[] | null>(null);

  useEffect(() => {
    setList(null);
    if (!open || query.trim().length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      searchMessages(channelId, query.trim()).then(
        (next) => current && setList(next),
        (e) => useMessages.setState({ error: String(e) }),
      );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [open, query, channelId]);

  return (
    <span className="relative" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <IconButton label="Cerca nei messaggi" onClick={() => setOpen((v) => !v)}><SearchIcon size={16} /></IconButton>
      {open && (
        <Results
          list={list}
          empty="Nessun risultato."
          onClose={() => setOpen(false)}
          header={
            <input
              autoFocus
              value={query}
              aria-label="Testo da cercare"
              placeholder="Cerca in questa conversazione"
              onChange={(e) => setQuery(e.target.value)}
              className="mb-1 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none focus:border-violet"
            />
          }
        />
      )}
    </span>
  );
}
