/** Stato di presenza di un server: chiave = id utente, un elemento per ogni app aperta. */
export function voiceMembers(states: Record<string, { voice?: string | null }[]>[]): Record<string, string[]> {
  const found: Record<string, Set<string>> = {};
  for (const state of states)
    for (const [userId, metas] of Object.entries(state))
      for (const { voice } of metas) if (voice) (found[voice] ??= new Set()).add(userId);
  return Object.fromEntries(Object.entries(found).map(([channelId, ids]) => [channelId, [...ids]]));
}
