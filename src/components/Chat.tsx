import { motion } from "framer-motion";
import { AtSign, Hash, Pencil, SendHorizontal, Trash2, Users } from "lucide-react";
import { Fragment, type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useApp } from "../stores/app";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import type { Channel, Message } from "../types";
import { Avatar } from "./Avatar";
import { IconButton } from "./IconButton";
import { TypingLine, useSendTyping } from "./Typing";

const time = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" });
const GROUP_MS = 5 * 60_000;
const MAX = 4000;

/** Invio conferma, Shift+Invio va a capo (non durante la composizione IME). */
const isSubmit = (e: KeyboardEvent) => e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing;

function Row({ message, grouped }: { message: Message; grouped: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const mine = useData((s) => s.me.id === message.authorId);
  const known = useData((s) => s.users[message.authorId]);
  const author = known ?? { id: message.authorId, name: "Utente", color: "#71717a" };

  const save = () => {
    const next = draft?.trim();
    if (next && next !== message.content) void useMessages.getState().edit(message, next);
    setDraft(null);
  };

  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      onMouseLeave={() => setConfirming(false)}
      className={`group relative flex gap-3 px-4 py-0.5 hover:bg-white/[0.04] ${grouped ? "" : "mt-4"}`}
    >
      <div className="w-10 shrink-0">
        {grouped ? (
          <time className="invisible text-[10px] text-zinc-500 group-hover:visible">{time.format(message.createdAt)}</time>
        ) : (
          <Avatar user={author} size={40} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        {!grouped && (
          <p className="flex items-baseline gap-2">
            <span className="font-semibold" style={{ color: author.color }}>{author.name}</span>
            <time className="text-[11px] text-zinc-500">{time.format(message.createdAt)}</time>
          </p>
        )}
        {draft === null ? (
          <div className="markdown text-[15px] leading-relaxed">
            <Markdown
              remarkPlugins={[remarkGfm]}
              // I link non navigano (sostituirebbero l'app) e le immagini remote non si caricano.
              components={{
                a: ({ children, href }) => <a title={href}>{children}</a>,
                img: ({ alt }) => <span>{alt}</span>,
              }}
            >
              {message.content}
            </Markdown>
            {message.editedAt !== null && <span className="text-[10px] text-zinc-500">(modificato)</span>}
          </div>
        ) : (
          <div>
            <textarea
              autoFocus
              aria-label="Modifica messaggio"
              value={draft}
              maxLength={MAX}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setDraft(null);
                if (isSubmit(e)) {
                  e.preventDefault();
                  save();
                }
              }}
              className="glass-raised field-sizing-content w-full resize-none rounded-lg px-3 py-2 text-[15px] outline-none"
            />
            <p className="text-[11px] text-zinc-500">Invio per salvare, Esc per annullare</p>
          </div>
        )}
      </div>
      {mine && draft === null && (
        <div className="glass-raised absolute -top-3 right-4 flex rounded-lg p-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
          <IconButton label="Modifica" onClick={() => setDraft(message.content)}><Pencil size={14} /></IconButton>
          {confirming ? (
            <button className="px-2 text-xs font-semibold text-rose-400" onClick={() => void useMessages.getState().remove(message)}>
              Elimina davvero
            </button>
          ) : (
            <IconButton label="Elimina" onClick={() => setConfirming(true)}><Trash2 size={14} /></IconButton>
          )}
        </div>
      )}
    </motion.li>
  );
}

function Composer({ channelId, label }: { channelId: string; label: string }) {
  const [text, setText] = useState("");
  const typing = useSendTyping(channelId);
  const send = async () => {
    const content = text.trim();
    if (!content) return;
    setText("");
    if (!(await useMessages.getState().send(channelId, content))) setText(content);
  };
  return (
    <>
    <TypingLine channelId={channelId} />
    <div className="glass-raised mx-4 mb-4 flex items-end gap-2 rounded-2xl px-4 py-2.5 transition-shadow focus-within:border-violet/60 focus-within:shadow-[0_0_28px_-6px_rgb(139_92_246/0.8)]">
      <textarea
        rows={1}
        value={text}
        maxLength={MAX}
        placeholder={label}
        aria-label={label}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value.trim()) typing();
        }}
        onKeyDown={(e) => {
          if (isSubmit(e)) {
            e.preventDefault();
            void send();
          }
        }}
        className="field-sizing-content max-h-40 flex-1 resize-none bg-transparent text-[15px] outline-none! placeholder:text-zinc-500"
      />
      <IconButton label="Invia" onClick={() => void send()}><SendHorizontal size={17} /></IconButton>
    </div>
    </>
  );
}

export function Chat({ channel }: { channel: Channel }) {
  const messages = useMessages((s) => s.byChannel[channel.id]);
  const error = useMessages((s) => s.error);
  const toggle = useApp((s) => s.toggle);
  const showMembers = useApp((s) => s.showMembers);
  const feed = useRef<HTMLDivElement>(null);
  const Icon = channel.kind === "dm" ? AtSign : Hash;
  const lastId = messages?.at(-1)?.id;

  useEffect(() => {
    void useMessages.getState().load(channel.id);
  }, [channel.id]);

  // In fondo al cambio canale e a ogni nuovo messaggio (non quando si modifica).
  useLayoutEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [channel.id, lastId]);

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-black/30">
      <header className="glass z-10 flex h-13 shrink-0 items-center gap-2 border-x-0 border-t-0 px-4">
        <Icon size={18} className="text-zinc-500" />
        <h2 className="font-display text-sm font-semibold">{channel.name}</h2>
        {channel.kind !== "dm" && (
          <span className="ml-auto">
            <IconButton label={showMembers ? "Nascondi membri" : "Mostra membri"} onClick={() => toggle("showMembers")}>
              <Users size={17} />
            </IconButton>
          </span>
        )}
      </header>
      <div ref={feed} className="flex-1 overflow-y-auto pt-2 pb-4">
        <ul key={channel.id}>
          {messages?.length === 0 && (
            <li className="px-4 pt-6 text-sm text-zinc-500">Ancora nessun messaggio. Scrivi il primo qui sotto.</li>
          )}
          {messages?.map((m, i) => {
            const prev = messages[i - 1];
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
            const grouped = !newDay && prev?.authorId === m.authorId && m.createdAt - prev.createdAt < GROUP_MS;
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <li className="mx-4 mt-4 flex items-center gap-3 text-[11px] text-zinc-500 before:h-px before:flex-1 before:bg-white/10 after:h-px after:flex-1 after:bg-white/10">
                    {day.format(m.createdAt)}
                  </li>
                )}
                <Row message={m} grouped={grouped} />
              </Fragment>
            );
          })}
        </ul>
      </div>
      {error && <p role="alert" className="mx-4 mb-2 text-xs text-rose-400">{error}</p>}
      <Composer key={channel.id} channelId={channel.id} label={`Scrivi in ${channel.kind === "dm" ? "@" : "#"}${channel.name}`} />
    </main>
  );
}
