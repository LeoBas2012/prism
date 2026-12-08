import { motion } from "framer-motion";
import { CornerUpRight, Pencil, Pin, PinOff, Reply, SmilePlus, Trash2 } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { mediaKind, preview as short } from "../services/alerts";
import { isOurFile } from "../services/files";
import { firstLink, isGif } from "../services/links";
import { mentionPattern, remarkMentions } from "../services/mentions";
import { asMember, can, rolesOf } from "../services/roles";
import { remarkSpoilers } from "../services/spoiler";
import { useCurrent } from "../stores/app";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import type { Message } from "../types";
import { Avatar } from "./Avatar";
import { Badge } from "./Badge";
import { Embed } from "./Embed";
import { EmojiPicker } from "./EmojiPicker";
import { IconButton } from "./IconButton";
import { Lightbox } from "./Lightbox";
import { AudioPlayer, SaveButton, VideoPlayer } from "./Media";

const time = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" });
export const MAX = 4000;

/** Invio conferma, Shift+Invio va a capo (non durante la composizione IME). */
export const isSubmit = (e: KeyboardEvent) => e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing;

/** Testo di un messaggio ridotto a una riga, per le citazioni. */
export const preview = (content: string) => short(content).replace(/\s+/g, " ");

function Spoiler({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  if (shown) return <span className="rounded bg-white/10 px-0.5">{children}</span>;
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label="Spoiler: mostra"
      onClick={() => setShown(true)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setShown(true))}
      className="spoiler"
    >
      <span aria-hidden>{children}</span>
    </span>
  );
}

function Content({ text }: { text: string }) {
  const users = useData((s) => s.users);
  const [zoom, setZoom] = useState<{ src: string; name: string } | null>(null);
  const link = firstLink(text);
  return (
    <>
      <Markdown
        remarkPlugins={[remarkGfm, remarkSpoilers, remarkMentions(Object.values(users).map((u) => u.name))]}
        // Si mostrano solo i file del nostro storage: i link non navigano e le immagini esterne non si caricano.
        components={{
          span: ({ className, children }) => (className === "spoiler" ? <Spoiler>{children}</Spoiler> : <span className={className}>{children}</span>),
          a: ({ children, href }) => {
            if (!isOurFile(href)) return <a title={href}>{children}</a>;
            const name = href.split("/").pop()!;
            const kind = mediaKind(name);
            if (kind === "audio") return <AudioPlayer url={href} name={name} />;
            if (kind === "video") return <VideoPlayer url={href} name={name} />;
            return (
              <span className="glass-raised my-1 inline-flex rounded-xl p-1">
                <SaveButton url={href} name={name} label={name} />
              </span>
            );
          },
          img: ({ alt = "", src }) =>
            typeof src === "string" && isGif(src) ? (
              <img src={src} alt={alt} className="my-1 block max-h-60 max-w-full rounded-xl" />
            ) : typeof src === "string" && isOurFile(src) ? (
              <button className="my-1 inline-block cursor-zoom-in align-top" onClick={() => setZoom({ src, name: alt })}>
                <img src={src} alt={alt} className="max-h-72 max-w-full rounded-xl border border-white/10" />
              </button>
            ) : (
              <span>{alt}</span>
            ),
        }}
      >
        {text}
      </Markdown>
      {link && <Embed url={link} />}
      {zoom && <Lightbox {...zoom} onClose={() => setZoom(null)} />}
    </>
  );
}

function Quote({ message }: { message: Message }) {
  const original = useMessages((s) => s.byChannel[message.channelId]?.find((m) => m.id === message.replyToId));
  const user = useData((s) => (original ? s.users[original.authorId] : undefined));
  const { server } = useCurrent();
  const author = user && asMember(server, user);
  return (
    <button
      className="mb-0.5 flex max-w-full items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100"
      onClick={() => document.getElementById(`msg-${message.replyToId}`)?.scrollIntoView({ block: "center", behavior: "smooth" })}
    >
      <CornerUpRight size={12} className="shrink-0" />
      {original ? (
        <>
          <span className="shrink-0 font-semibold" style={{ color: (original && rolesOf(server, original.authorId)[0]?.color) ?? author?.color }}>{author?.name ?? "Utente"}</span>
          <span className="truncate">{preview(original.content)}</span>
        </>
      ) : (
        <span className="italic">Messaggio non disponibile</span>
      )}
    </button>
  );
}

function Reactions({ message }: { message: Message }) {
  const users = useData((s) => s.users);
  const myId = useData((s) => s.me.id);
  if (message.reactions.length === 0) return null;
  const emojis = [...new Set(message.reactions.map((r) => r.emoji))];
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {emojis.map((emoji) => {
        const list = message.reactions.filter((r) => r.emoji === emoji);
        const mine = list.some((r) => r.userId === myId);
        return (
          <button
            key={emoji}
            aria-pressed={mine}
            title={list.map((r) => users[r.userId]?.name ?? "Utente").join(", ")}
            onClick={() => void useMessages.getState().react(message, emoji)}
            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${
              mine ? "border-violet/60 bg-violet/25" : "border-white/10 bg-white/5 hover:bg-white/10"
            }`}
          >
            {emoji} <span>{list.length}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MessageRow({ message, grouped }: { message: Message; grouped: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const me = useData((s) => s.me);
  const known = useData((s) => s.users[message.authorId]);
  const mine = me.id === message.authorId;
  const { server } = useCurrent();
  const author = asMember(server, known ?? { id: message.authorId, name: "Utente", color: "#71717a" });
  const canPin = message.channelId.startsWith("dm-") || can(server, me.id, "canPin");
  const mentionsMe = !mine && !!me.name && message.content.search(mentionPattern([me.name])!) >= 0;

  const save = () => {
    const next = draft?.trim();
    if (next && next !== message.content) void useMessages.getState().edit(message, next);
    setDraft(null);
  };

  return (
    <motion.li
      id={`msg-${message.id}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      onMouseLeave={() => setConfirming(false)}
      className={`group relative flex gap-3 px-4 py-0.5 ${grouped ? "" : "mt-4"} ${
        mentionsMe ? "bg-violet/15 shadow-[inset_2px_0_0_var(--color-violet)]" : "hover:bg-white/[0.04]"
      }`}
    >
      <div className="w-10 shrink-0">
        {grouped ? (
          <time className="invisible text-[10px] text-zinc-500 group-hover:visible">{time.format(message.createdAt)}</time>
        ) : (
          <Avatar user={author} size={40} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        {message.pinned && (
          <p className="flex items-center gap-1 text-[11px] text-amber-400"><Pin size={11} /> Fissato</p>
        )}
        {message.replyToId && <Quote message={message} />}
        {!grouped && (
          <p className="flex items-baseline gap-2">
            <span className="font-semibold" style={{ color: rolesOf(server, author.id)[0]?.color ?? author.color }}>{author.name}</span>
            <Badge user={author} />
            <time className="text-[11px] text-zinc-500">{time.format(message.createdAt)}</time>
          </p>
        )}
        {draft === null ? (
          <div className="markdown text-[15px] leading-relaxed">
            <Content text={message.content} />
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
        <Reactions message={message} />
      </div>
      {draft === null && (
        <div className="glass-raised absolute -top-3 right-4 z-10 flex rounded-lg p-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
          <EmojiPicker label="Reagisci" icon={<SmilePlus size={14} />} up={false} onPick={(e) => void useMessages.getState().react(message, e, true)} />
          <IconButton label="Rispondi" onClick={() => useMessages.getState().replyTo(message.channelId, message)}><Reply size={14} /></IconButton>
          {canPin && (
            <IconButton label={message.pinned ? "Togli dai fissati" : "Fissa messaggio"} onClick={() => void useMessages.getState().pin(message)}>
              {message.pinned ? <PinOff size={14} /> : <Pin size={14} />}
            </IconButton>
          )}
          {mine && <IconButton label="Modifica" onClick={() => setDraft(message.content)}><Pencil size={14} /></IconButton>}
          {mine &&
            (confirming ? (
              <button className="px-2 text-xs font-semibold text-rose-400" onClick={() => void useMessages.getState().remove(message)}>
                Elimina davvero
              </button>
            ) : (
              <IconButton label="Elimina" onClick={() => setConfirming(true)}><Trash2 size={14} /></IconButton>
            ))}
        </div>
      )}
    </motion.li>
  );
}
