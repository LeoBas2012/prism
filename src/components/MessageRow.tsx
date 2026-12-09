import { motion } from "framer-motion";
import { Bookmark, Clock, CornerUpRight, Flag, History, Languages, MailOpen, MessagesSquare, MoreHorizontal, Pencil, Pin, PinOff, Reply, SmilePlus, Sparkles, Trash2 } from "lucide-react";
import { type KeyboardEvent, memo, type ReactNode, useEffect, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { isEncrypted, openFrom } from "../stores/security";
import { NUMBERS } from "../services/commands";
import { kindOf } from "../services/activity";
import { parsePoll } from "../services/polls";
import { mediaKind, preview as short } from "../services/alerts";
import { customReaction } from "../services/emoji";
import { isOurFile } from "../services/files";
import { firstLink, isGif } from "../services/links";
import { mentionPattern, remarkMentions } from "../services/mentions";
import { asMember, can, rolesOf } from "../services/roles";
import { remarkSpoilers } from "../services/spoiler";
import { useApp, useCurrent } from "../stores/app";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import { addBookmark, editHistory, markUnread, translateMessage } from "../stores/chatTools";
import { reportMessage } from "../stores/manage";
import { highlight, type TokenType } from "../services/highlight";
import { resolveLang } from "../services/i18n";
import { createThread } from "../stores/threads";
import type { Message } from "../types";
import { ActivityCard } from "./Activity";
import { PollCard } from "./Poll";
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

const TOKEN: Record<Exclude<TokenType, "plain">, string> = { keyword: "text-sky-300", string: "text-emerald-300", comment: "text-zinc-500 italic", number: "text-amber-300" };

/** Un privato cifrato si apre qui, col codice del dispositivo; gli altri passano com'erano. */
function Opened({ message }: { message: Message }) {
  const encrypted = isEncrypted(message.content);
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (encrypted) void openFrom(message.channelId.slice(3), message.content).then((t) => setText(t ?? ""));
  }, [encrypted, message.channelId, message.content]);
  if (!encrypted) return <Content text={message.content} />;
  if (text === null) return <span className="text-zinc-500">🔒 …</span>;
  return text ? <><span title="Messaggio cifrato" className="mr-1 text-xs">🔒</span><Content text={text} /></> : <span className="text-zinc-500 italic">🔒 Messaggio cifrato: non lo riesco a leggere con la chiave di questo dispositivo</span>;
}

function Content({ text }: { text: string }) {
  const users = useData((s) => s.users);
  const [zoom, setZoom] = useState<{ src: string; name: string } | null>(null);
  const link = firstLink(text);
  return (
    <>
      <Markdown
        remarkPlugins={[remarkGfm, remarkSpoilers, remarkMentions([...Object.values(users).map((u) => u.name), "gemini"])]}
        // Si mostrano solo i file del nostro storage: i link non navigano e le immagini esterne non si caricano.
        components={{
          code: ({ className, children }) => {
            const code = String(children);
            const lang = /language-([\w+-]+)/.exec(className ?? "")?.[1];
            // Il codice nel testo (senza linguaggio e su una riga) resta com'è.
            if (!lang && !code.includes("\n")) return <code className={className}>{children}</code>;
            return <code className={className}>{highlight(code.replace(/\n$/, ""), lang).map((t, i) => (t.type === "plain" ? t.text : <span key={i} className={TOKEN[t.type]}>{t.text}</span>))}</code>;
          },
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
            typeof src === "string" && /^:[a-z0-9_]+:$/.test(alt) && isOurFile(src) ? (
              <img src={src} alt={alt} title={alt} className="inline-block size-[1.5em] object-contain align-text-bottom" />
            ) : typeof src === "string" && alt.startsWith("sticker:") && (isOurFile(src) || isGif(src)) ? (
              <img src={src} alt={`Sticker ${alt.slice(8)}`} title={alt.slice(8)} className="my-1 block size-40 object-contain" />
            ) : typeof src === "string" && isGif(src) ? (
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
  // Le caselle 1️⃣… di un sondaggio si vedono già nella sua scheda.
  const hidden = parsePoll(message.content) ? NUMBERS : [];
  const emojis = [...new Set(message.reactions.map((r) => r.emoji))].filter((e) => !hidden.includes(e));
  if (emojis.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {emojis.map((emoji) => {
        const list = message.reactions.filter((r) => r.emoji === emoji);
        const mine = list.some((r) => r.userId === myId);
        const isSuper = list.some((r) => r.super);
        const custom = customReaction(emoji);
        const picture = custom && isOurFile(custom.url) ? <img src={custom.url} alt={`:${custom.name}:`} className="size-4 object-contain" /> : (custom?.name ?? emoji);
        return (
          <button
            key={emoji}
            aria-pressed={mine}
            title={list.map((r) => users[r.userId]?.name ?? "Utente").join(", ")}
            onClick={() => void useMessages.getState().react(message, emoji)}
            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${
              mine ? "border-violet/60 bg-violet/25" : "border-white/10 bg-white/5 hover:bg-white/10"
            } ${isSuper ? "super-reaction" : ""}`}
          >
            {picture} <span>{list.length}</span>
            {isSuper && <span aria-hidden className="super-burst">{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ rotate: `${i * 45}deg` }}>{picture}</i>)}</span>}
          </button>
        );
      })}
    </div>
  );
}

export const MessageRow = memo(function MessageRow({ message, grouped }: { message: Message; grouped: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [reporting, setReporting] = useState<"" | "asking" | "sent">("");
  const [why, setWhy] = useState("");
  const [menu, setMenu] = useState(false);
  const [translation, setTranslation] = useState<string | null>(null);
  const [history, setHistory] = useState<{ content: string; editedAt: string }[] | null>(null);
  const lang = useApp((s) => s.look.lang);
  const fail = (e: unknown) => useMessages.setState({ error: e instanceof Error ? e.message : String(e) });
  const me = useData((s) => s.me);
  const known = useData((s) => s.users[message.authorId]);
  const mine = me.id === message.authorId;
  const { server } = useCurrent();
  // Un bot non è il proprietario del webhook: nome suo e niente profilo.
  // Gemini ha un profilo vero (con la sua immagine): lo usa anche quando risponde in un canale.
  const botUser = useData((s) => (message.botName ? Object.values(s.users).find((u) => u.isBot && u.name === message.botName) : undefined));
  const author = message.botName
    ? botUser ?? { id: "bot", name: message.botName, color: "#a1a1aa" }
    : asMember(server, known ?? { id: message.authorId, name: "Utente", color: "#71717a" });
  const { channel } = useCurrent();
  const thread = server.threads.find((t) => t.fromMessage === message.id);
  const canPin = message.channelId.startsWith("dm-") || can(server, me.id, "canPin");
  const canModerate = !message.channelId.startsWith("dm-") && can(server, me.id, "canDelete");
  const canReport = !mine && !message.botName && !message.channelId.startsWith("dm-") && server.id !== "home";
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
      // Col dito non c'è il passaggio sopra: un tocco dà il fuoco e mostra le azioni.
      tabIndex={-1}
      className={`group relative flex gap-3 px-4 py-0.5 ${grouped ? "" : "mt-4"} ${
        mentionsMe ? "bg-violet/15 shadow-[inset_2px_0_0_var(--color-violet)]" : "hover:bg-white/[0.04]"
      }`}
    >
      <div className="w-10 shrink-0">
        {grouped ? (
          <time className="invisible text-[0.625rem] text-zinc-500 group-hover:visible">{time.format(message.createdAt)}</time>
        ) : (
          <Avatar user={author} size={40} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        {message.pinned && (
          <p className="flex items-center gap-1 text-[0.6875rem] text-amber-400"><Pin size={11} /> Fissato</p>
        )}
        {message.replyToId && <Quote message={message} />}
        {!grouped && (
          <p className="flex items-baseline gap-2">
            <span className="font-semibold" style={{ color: rolesOf(server, author.id)[0]?.color ?? author.color }}>{author.name}</span>
            <Badge user={author} />
            {message.botName && <span className="rounded bg-sky-500/25 px-1 text-[0.625rem] font-bold text-sky-200">BOT</span>}
            <time className="text-[0.6875rem] text-zinc-500">{time.format(message.createdAt)}</time>
          </p>
        )}
        {draft === null ? (
          <div className="markdown text-[0.9375rem] leading-relaxed">
            {parsePoll(message.content) ? <PollCard message={message} /> : kindOf(message.content) ? <ActivityCard message={message} /> : <Opened message={message} />}
            {message.editedAt !== null && (mine || canModerate) ? (
              <button className="text-[0.625rem] text-zinc-500 hover:text-zinc-200" onClick={() => (history ? setHistory(null) : editHistory(message).then(setHistory, fail))}>(modificato)</button>
            ) : (
              message.editedAt !== null && <span className="text-[0.625rem] text-zinc-500">(modificato)</span>
            )}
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
              className="glass-raised field-sizing-content w-full resize-none rounded-lg px-3 py-2 text-[0.9375rem] outline-none"
            />
            <p className="text-[0.6875rem] text-zinc-500">Invio per salvare, Esc per annullare</p>
          </div>
        )}
        {translation !== null && (
          <p className="mt-1 rounded-lg border-l-2 border-cyan/60 bg-white/5 px-2 py-1 text-sm break-words whitespace-pre-wrap text-zinc-200">
            {translation}
            <button className="ml-2 text-xs text-zinc-500 hover:text-white" onClick={() => setTranslation(null)}>Nascondi</button>
          </p>
        )}
        {history && (
          <div className="mt-1 rounded-lg border border-white/10 p-2 text-xs text-zinc-400">
            <p className="mb-1 font-semibold text-zinc-300">Versioni precedenti</p>
            {history.length === 0 ? <p>Nessuna.</p> : (
              <ol className="space-y-1">
                {history.map((h, i) => (
                  <li key={i}><span className="text-zinc-500">{time.format(Date.parse(h.editedAt))}</span> <span className="break-words whitespace-pre-wrap">{h.content}</span></li>
                ))}
              </ol>
            )}
          </div>
        )}
        {message.expiresAt && (
          <p className="mt-0.5 flex items-center gap-1 text-[0.6875rem] text-zinc-500"><Clock size={11} /> Si cancella alle {time.format(message.expiresAt)}</p>
        )}
        <Reactions message={message} />
        {thread && (
          <button onClick={() => useApp.getState().openChannel(server.id, thread.id)} className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-cyan hover:underline">
            <MessagesSquare size={12} /> {thread.name}
          </button>
        )}
      </div>
      {draft === null && (
        <div className="glass-raised absolute -top-3 right-4 z-10 flex rounded-lg p-0.5 opacity-0 pointer-coarse:pointer-events-none group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100 pointer-coarse:group-focus-within:pointer-events-auto pointer-coarse:group-focus-within:opacity-100">
          <EmojiPicker label="Reagisci" icon={<SmilePlus size={14} />} up={false} onPick={(e, url = "") => void useMessages.getState().react(message, e + url, true)} />
          <EmojiPicker label="Super reazione" icon={<Sparkles size={14} />} up={false} onPick={(e, url = "") => void useMessages.getState().react(message, e + url, true, true)} />
          <IconButton label="Rispondi" onClick={() => useMessages.getState().replyTo(message.channelId, message)}><Reply size={14} /></IconButton>
          {channel?.id === message.channelId && channel.kind === "text" && !thread && (
            <IconButton
              label="Apri un thread"
              onClick={() => createThread(server.id, channel.id, preview(message.content).slice(0, 50) || "Thread", { messageId: message.id }).catch((e) => useMessages.setState({ error: String(e) }))}
            >
              <MessagesSquare size={14} />
            </IconButton>
          )}
          {canPin && (
            <IconButton label={message.pinned ? "Togli dai fissati" : "Fissa messaggio"} onClick={() => void useMessages.getState().pin(message)}>
              {message.pinned ? <PinOff size={14} /> : <Pin size={14} />}
            </IconButton>
          )}
          {mine && !isEncrypted(message.content) && <IconButton label="Modifica" onClick={() => setDraft(message.content)}><Pencil size={14} /></IconButton>}
          <span className="relative">
            <IconButton label="Altro" onClick={() => setMenu((v) => !v)}><MoreHorizontal size={14} /></IconButton>
            {menu && (
              <>
                <div className="fixed inset-0" onClick={() => setMenu(false)} />
                <ul className="glass-raised absolute top-8 right-0 z-30 w-52 rounded-xl p-1 text-sm">
                  {(
                    [
                      [Languages, "Traduci", () => (setTranslation("Traduco…"), translateMessage(message, resolveLang(lang)).then(setTranslation, (e) => (setTranslation(null), fail(e))))],
                      [Bookmark, "Salva nei segnalibri", () => addBookmark(message).catch(fail)],
                      [MailOpen, "Segna come non letto", () => markUnread(message).catch(fail)],
                    ] as const
                  ).map(([Icon, label, action]) => (
                    <li key={label}>
                      <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/10" onClick={() => (setMenu(false), void action())}>
                        <Icon size={14} /> {label}
                      </button>
                    </li>
                  ))}
                  {message.editedAt !== null && (mine || canModerate) && (
                    <li>
                      <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/10" onClick={() => (setMenu(false), editHistory(message).then(setHistory, fail))}>
                        <History size={14} /> Cronologia modifiche
                      </button>
                    </li>
                  )}
                </ul>
              </>
            )}
          </span>
          {canReport && (
            reporting === "asking" ? (
              <span className="flex items-center gap-1 px-1">
                <input
                  autoFocus
                  value={why}
                  maxLength={200}
                  onChange={(e) => setWhy(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && setReporting("")}
                  placeholder="Motivo (facoltativo)"
                  aria-label="Motivo della segnalazione"
                  className="w-36 rounded border border-white/10 bg-black/40 px-1.5 py-0.5 text-xs outline-none"
                />
                <button
                  className="px-1 text-xs font-semibold text-amber-300"
                  onClick={() => reportMessage(message.id, why.trim()).then(() => (setReporting("sent"), setWhy("")), (e) => (setReporting(""), useMessages.setState({ error: e instanceof Error ? e.message : String(e) })))}
                >
                  Segnala
                </button>
              </span>
            ) : (
              <IconButton label={reporting === "sent" ? "Segnalato ai moderatori" : "Segnala ai moderatori"} pressed={reporting === "sent"} onClick={() => reporting !== "sent" && setReporting("asking")}><Flag size={14} /></IconButton>
            )
          )}
          {(mine || canModerate || (server.official && server.ownerId === me.id)) &&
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
});
