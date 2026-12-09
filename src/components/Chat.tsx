import { AtSign, Bell, BellOff, Hash, Lock, MessagesSquare, Phone, Users } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { canWrite } from "../services/community";
import { useApp, useCurrent } from "../stores/app";
import { startCall } from "../stores/calls";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import { markRead } from "../stores/unread";
import type { Channel } from "../types";
import { Composer } from "./Composer";
import { FriendButton, RequestBar } from "./FriendBar";
import { IconButton } from "./IconButton";
import { MessageRow } from "./MessageRow";
import { ThreadActions, ThreadsButton } from "./Threads";
import { Recap } from "./AiTools";
import { toggleMute, useMutes } from "../stores/notifications";
import { canEncryptTo, e2eOn, setE2eOn } from "../stores/security";
import { Pins } from "./Pins";
import { Saved } from "./Saved";
import { Search } from "./Search";

const day = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" });
const GROUP_MS = 5 * 60_000;

/** Cifratura del privato: si accende solo se anche l'altro ha attivato la sua chiave. */
function LockButton({ peer }: { peer: string }) {
  const [on, setOn] = useState(e2eOn(peer));
  const [ok, setOk] = useState(false);
  useEffect(() => {
    setOn(e2eOn(peer));
    void canEncryptTo(peer).then(setOk);
  }, [peer]);
  if (!ok) return null;
  return (
    <IconButton label={on ? "Togli la cifratura" : "Cifra i messaggi"} pressed={on} onClick={() => { setE2eOn(peer, !on); setOn(!on); }}>
      <Lock size={16} />
    </IconButton>
  );
}

/** Silenzia o riattiva il canale (o la conversazione privata): né suoni né notifiche push. */
function MuteButton({ channelId }: { channelId: string }) {
  const muted = useMutes((s) => s.muted.includes(channelId));
  return (
    <IconButton label={muted ? "Riattiva le notifiche" : "Silenzia"} pressed={muted} onClick={() => void toggleMute(channelId).catch(() => {})}>
      {muted ? <BellOff size={16} /> : <Bell size={16} />}
    </IconButton>
  );
}

export function Chat({ channel }: { channel: Channel }) {
  const messages = useMessages((s) => s.byChannel[channel.id]);
  const error = useMessages((s) => s.error);
  const toggle = useApp((s) => s.toggle);
  const showMembers = useApp((s) => s.showMembers);
  const feed = useRef<HTMLDivElement>(null);
  const Icon = channel.kind === "dm" ? AtSign : channel.kind === "thread" ? MessagesSquare : Hash;
  const lastId = messages?.at(-1)?.id;
  const list = useRef<HTMLUListElement>(null);
  const atBottom = useRef(true);

  useEffect(() => {
    void useMessages.getState().load(channel.id);
  }, [channel.id]);

  // Letto solo se la finestra è davvero davanti.
  useEffect(() => {
    if (!lastId) return;
    const read = () => document.hasFocus() && void markRead(channel.id);
    read();
    window.addEventListener("focus", read);
    return () => window.removeEventListener("focus", read);
  }, [channel.id, lastId]);

  // Immagini e reazioni allungano la lista dopo il disegno: chi era in fondo ci resta.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (atBottom.current && feed.current) feed.current.scrollTop = feed.current.scrollHeight;
    });
    observer.observe(list.current!);
    return () => observer.disconnect();
  }, [channel.id]);

  // In fondo al cambio canale e a ogni nuovo messaggio (non quando si modifica).
  useLayoutEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [channel.id, lastId]);

  const { server } = useCurrent();
  const myId = useData((s) => s.me.id);
  const friend = useData((s) => channel.kind === "dm" && s.friends[channel.id.slice(3)] === "friend" && !s.users[channel.id.slice(3)]?.isBot);

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-black/30">
      <header className="glass z-10 flex h-13 shrink-0 items-center gap-2 border-x-0 border-t-0 px-4">
        <Icon size={18} className="text-zinc-500" />
        <h2 className="font-display text-sm font-semibold">{channel.name}</h2>
        <span className="ml-auto flex gap-1">
          {channel.kind === "dm" && <FriendButton key={`f-${channel.id}`} peer={channel.id.slice(3)} name={channel.name} />}
          {friend && (
            <IconButton label={`Chiama ${channel.name}`} onClick={() => void startCall(channel.id.slice(3))}><Phone size={16} /></IconButton>
          )}
          {channel.kind === "thread" && <ThreadActions key={`a-${channel.id}`} thread={channel} />}
          {channel.kind === "text" && <ThreadsButton key={`t-${channel.id}`} channelId={channel.id} />}
          {channel.kind === "dm" && <LockButton peer={channel.id.slice(3)} />}
          <MuteButton channelId={channel.id} />
          {channel.kind !== "dm" && <Recap key={`r-${channel.id}`} channelId={channel.id} />}
          <Search key={`s-${channel.id}`} channelId={channel.id} />
          <Pins key={channel.id} channelId={channel.id} />
          <Saved />
          {channel.kind !== "dm" && (
            <IconButton label={showMembers ? "Nascondi membri" : "Mostra membri"} onClick={() => toggle("showMembers")}>
              <Users size={17} />
            </IconButton>
          )}
        </span>
      </header>
      <div
        ref={feed}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 overflow-y-auto pt-4 pb-4"
      >
        <ul ref={list} key={channel.id} className="anim-fade">
          {messages?.length === 0 && (
            <li className="px-4 pt-6 text-sm text-zinc-500">Ancora nessun messaggio. Scrivi il primo qui sotto.</li>
          )}
          {messages?.map((m, i) => {
            const prev = messages[i - 1];
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
            const grouped = !newDay && !m.replyToId && prev?.authorId === m.authorId && prev?.botName === m.botName && m.createdAt - prev.createdAt < GROUP_MS;
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <li className="mx-4 mt-4 flex items-center gap-3 text-[0.6875rem] text-zinc-500 before:h-px before:flex-1 before:bg-white/10 after:h-px after:flex-1 after:bg-white/10">
                    {day.format(m.createdAt)}
                  </li>
                )}
                <MessageRow message={m} grouped={grouped} />
              </Fragment>
            );
          })}
        </ul>
      </div>
      {error && <p role="alert" className="mx-4 mb-2 text-xs text-rose-400">{error}</p>}
      {channel.kind === "dm" && <RequestBar peer={channel.id.slice(3)} name={channel.name} />}
      {canWrite(server, channel, myId) ? (
        <Composer key={channel.id} channelId={channel.id} label={`Scrivi in ${channel.kind === "dm" ? "@" : "#"}${channel.name}`} />
      ) : (
        <p className="mx-4 mb-4 rounded-xl border border-white/10 px-4 py-3 text-sm text-zinc-400">Canale community: puoi leggere e reagire.</p>
      )}
    </main>
  );
}
