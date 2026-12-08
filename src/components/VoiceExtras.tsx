import { Shapes, Trash2 } from "lucide-react";
import { useEffect } from "react";
import { kindOf } from "../services/activity";
import { parsePoll } from "../services/polls";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import { markRead } from "../stores/unread";
import { ActivityCard } from "./Activity";
import { FeatureMenu } from "./FeatureMenu";
import { IconButton } from "./IconButton";
import { PollCard } from "./Poll";

/** L'ultimo sondaggio e l'ultima attività del canale vocale (12 ore), e il pulsante per aggiungerne. */
export function VoiceExtras({ channelId, joined }: { channelId: string; joined: boolean }) {
  const messages = useMessages((s) => s.byChannel[channelId]);
  useEffect(() => {
    void useMessages.getState().load(channelId);
  }, [channelId]);
  const lastId = messages?.at(-1)?.id;
  useEffect(() => {
    if (lastId && document.hasFocus()) void markRead(channelId);
  }, [channelId, lastId]);
  const recent = [...(messages ?? [])].reverse().filter((m) => Date.now() - m.createdAt < 12 * 3600_000);
  const poll = recent.find((m) => parsePoll(m.content));
  const activity = recent.find((m) => kindOf(m.content));
  const me = useData((s) => s.me.id);
  // Solo chi l'ha creata può toglierla; il server ha comunque le sue regole (RLS).
  const removable = (m: (typeof recent)[number]) =>
    m.authorId === me && (
      <div className="absolute right-1 top-1 z-10">
        <IconButton label="Rimuovi dalla chiamata" onClick={() => void useMessages.getState().remove(m)}>
          <Trash2 size={14} />
        </IconButton>
      </div>
    );
  return (
    <>
      {(poll || activity) && (
        <div className="mx-auto mb-2 flex max-h-56 w-full max-w-sm shrink-0 flex-col items-center overflow-y-auto px-3">
          {activity && (
            <div key={activity.id} className="relative w-full">
              {removable(activity)}
              <ActivityCard message={activity} />
            </div>
          )}
          {poll && (
            <div key={poll.id} className="relative w-full">
              {removable(poll)}
              <PollCard message={poll} />
            </div>
          )}
        </div>
      )}
      {joined && (
        <div className="mb-2 flex shrink-0 justify-center">
          <FeatureMenu
            channelId={channelId}
            trigger={(open) => (
              <button onClick={open} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm hover:bg-white/20">
                <Shapes size={16} /> Aggiungi funzionalità
              </button>
            )}
          />
        </div>
      )}
    </>
  );
}
