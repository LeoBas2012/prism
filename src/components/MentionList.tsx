import { asMember } from "../services/roles";
import type { User } from "../types";
import { useCurrent } from "../stores/app";
import { useData } from "../stores/data";
import { Avatar } from "./Avatar";

/** Chi si può menzionare qui: i membri del server, o l'altra persona nei messaggi privati. */
export function useMentionable(channelId: string, query: string | undefined) {
  const { server } = useCurrent();
  const users = useData((s) => s.users);
  if (query === undefined) return [];
  const ids = channelId.startsWith("dm-") ? [channelId.slice(3)] : server.memberIds;
  const bot = Object.values(users).find((u) => u.isBot);
  const gemini = { user: bot ?? { id: "gemini", name: "gemini", color: "#38bdf8" }, username: "gemini" };
  const people = ids
    .flatMap((id) => (users[id] ? [{ user: asMember(server, users[id]), username: users[id].name }] : []))
    .filter((p) => p.username.toLowerCase().includes(query) || p.user.name.toLowerCase().includes(query));
  // L'intelligenza artificiale per ultima: la prima scelta resta una persona.
  return [...people.slice(0, 7), ...("gemini".startsWith(query) ? [gemini] : [])];
}

export function MentionList({ people, active, onPick }: { people: { user: User; username: string }[]; active: number; onPick: (username: string) => void }) {
  return (
    <ul role="listbox" aria-label="Menziona" className="glass-raised absolute bottom-full left-0 z-30 mb-2 max-h-64 w-64 max-w-full overflow-y-auto rounded-xl bg-slab/95! p-1">
      {people.map((p, i) => (
        <li key={p.user.id} role="option" aria-selected={i === active}>
          <button
            type="button"
            // Il campo di testo non deve perdere il cursore.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(p.username)}
            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${i === active ? "bg-violet/25" : "hover:bg-white/10"}`}
          >
            <Avatar user={p.user} size={24} status />
            <span className="truncate">{p.user.name}</span>
            {p.user.name !== p.username && <span className="ml-auto truncate text-xs text-zinc-500">@{p.username}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
