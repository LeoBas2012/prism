import { useEffect, useState } from "react";
import { parsePoll } from "../services/polls";
import { useMessages } from "../stores/messages";
import { markRead } from "../stores/unread";
import { PollCard, PollDialog } from "./Poll";

/** Il sondaggio più recente del canale vocale (ultime 12 ore) e il pulsante per crearne uno. */
export function VoicePoll({ channelId, joined }: { channelId: string; joined: boolean }) {
  const messages = useMessages((s) => s.byChannel[channelId]);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    void useMessages.getState().load(channelId);
  }, [channelId]);
  const lastId = messages?.at(-1)?.id;
  useEffect(() => {
    if (lastId && document.hasFocus()) void markRead(channelId);
  }, [channelId, lastId]);
  const poll = [...(messages ?? [])].reverse().find((m) => Date.now() - m.createdAt < 12 * 3600_000 && parsePoll(m.content));
  return (
    <div className="mx-auto mb-2 flex max-h-56 w-full max-w-sm shrink-0 flex-col items-center overflow-y-auto px-3">
      {poll && <PollCard key={poll.id} message={poll} />}
      {joined && (
        <button onClick={() => setCreating(true)} className="text-xs text-zinc-400 hover:text-white">Nuovo sondaggio</button>
      )}
      {creating && <PollDialog channelId={channelId} onClose={() => setCreating(false)} />}
    </div>
  );
}
