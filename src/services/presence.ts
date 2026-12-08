/** Stato di presenza di un server: chiave = id utente, un elemento per ogni app aperta. */
export function voiceMembers(states: Record<string, { voice?: string | null }[]>[]): Record<string, string[]> {
  const found: Record<string, Set<string>> = {};
  for (const state of states)
    for (const [userId, metas] of Object.entries(state))
      for (const { voice } of metas) if (voice) (found[voice] ??= new Set()).add(userId);
  return Object.fromEntries(Object.entries(found).map(([channelId, ids]) => [channelId, [...ids]]));
}

export function gamesOf(states: Record<string, { game?: string | null }[]>[]): Record<string, string> {
  const found: Record<string, string> = {};
  for (const state of states)
    // Il testo arriva da un'altra app: si accetta solo una stringa corta.
    for (const [userId, metas] of Object.entries(state))
      for (const { game } of metas) if (typeof game === "string" && game) found[userId] = game.slice(0, 60);
  return found;
}
