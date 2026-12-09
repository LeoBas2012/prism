import { File as FileIcon, Plus, Reply, SendHorizontal, Smile, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAX_FILE, removeFiles, uploadAttachment } from "../services/files";
import { mentionQuery } from "../services/mentions";
import { supabase } from "../services/supabase";
import { COMMANDS, runCommand } from "../services/commands";
import { expandEmoji } from "../services/emoji";
import { assetsFor } from "../stores/assets";
import { scheduleMessage } from "../stores/chatTools";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import { sendActivity } from "./Activity";
import { EmojiPicker } from "./EmojiPicker";
import { FeatureMenu } from "./FeatureMenu";
import { GifPicker } from "./GifPicker";
import { IconButton } from "./IconButton";
import { MentionList, useMentionable } from "./MentionList";
import { PollDialog, sendPoll } from "./Poll";
import { isSubmit, MAX, preview } from "./MessageRow";
import { Recorder } from "./Recorder";
import { SendOptions } from "./SendOptions";
import { TypingLine, useSendTyping } from "./Typing";

const MAX_FILES = 5;
// Comandi che l'app gestisce da sola: non vanno al server dei bot.
const LOCAL = new Set(["dado", "moneta", "sondaggio", "lavagna", "tris", "scacchi", "youtube"]);
const ACTIVITIES = { "/lavagna": "board", "/tris": "tris", "/scacchi": "chess", "/youtube": "watch" } as const;

function Chip({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <li className="glass-raised relative flex h-16 min-w-16 max-w-44 items-center justify-center gap-2 rounded-xl px-1 text-xs">
      {url ? (
        <img src={url} alt={file.name} className="h-14 rounded-lg object-cover" />
      ) : (
        <>
          <FileIcon size={16} className="shrink-0" />
          <span className="truncate">{file.name}</span>
        </>
      )}
      <button aria-label={`Togli ${file.name}`} onClick={onRemove} className="absolute -top-1.5 -right-1.5 rounded-full bg-rose-600 p-0.5">
        <X size={11} />
      </button>
    </li>
  );
}

export function Composer({ channelId, label }: { channelId: string; label: string }) {
  // La bozza resta salvata per ogni conversazione, anche se chiudi l'app.
  const draftKey = `prism.draft.${channelId}`;
  const [text, setText] = useState(() => localStorage.getItem(draftKey) ?? "");
  useEffect(() => {
    if (text) localStorage.setItem(draftKey, text);
    else localStorage.removeItem(draftKey);
  }, [text, draftKey]);
  /** Secondi dopo cui i messaggi inviati si cancellano da soli (0 = mai). */
  const [ttl, setTtl] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const typing = useSendTyping(channelId);
  const reply = useMessages((s) => s.replies[channelId]);
  const replyAuthor = useData((s) => (reply ? s.users[reply.authorId]?.name : undefined));
  const [polling, setPolling] = useState(false);
  const [thinking, setThinking] = useState<"" | "Gemini" | "Il bot">("");
  const [caret, setCaret] = useState(0);
  const [choice, setChoice] = useState(0);
  const [dismissed, setDismissed] = useState(-1);
  const at = mentionQuery(text, caret);
  const people = useMentionable(channelId, at && at.start !== dismissed ? at.query : undefined);
  const active = Math.min(choice, people.length - 1);
  const mention = (username: string) => {
    const next = `${text.slice(0, at!.start)}@${username} `;
    setText(next + text.slice(caret));
    setCaret(next.length);
    // Il cursore torna dopo il nome, quando il campo ha il testo nuovo.
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(next.length, next.length);
    });
  };

  const add = (list: Iterable<File>) => {
    const next = [...list];
    const small = next.filter((f) => f.size <= MAX_FILE);
    useMessages.setState({ error: small.length < next.length ? "Ogni file può pesare al massimo 25 MB." : null });
    setFiles((old) => [...old, ...small].slice(0, MAX_FILES));
    input.current?.focus();
  };

  useEffect(() => {
    if (reply) input.current?.focus();
  }, [reply]);

  // Si può rilasciare un file ovunque nella finestra.
  useEffect(() => {
    const drop = (e: DragEvent) => {
      if (e.dataTransfer?.files.length) add(e.dataTransfer.files);
    };
    window.addEventListener("drop", drop);
    return () => window.removeEventListener("drop", drop);
  }, []);

  /** Carica i file e invia; `false` se non è partito niente. */
  const deliver = async (content: string, attached: File[]) => {
    setBusy(true);
    let links = "";
    try {
      const me = useData.getState().me.id;
      for (const file of attached) links += `${await uploadAttachment(me, file)}\n`;
      const full = [content, links.trim()].filter(Boolean).join("\n");
      if (full.length > MAX) throw new Error("Messaggio troppo lungo.");
      // Se l'invio fallisce i file caricati non restano orfani.
      if (!(await useMessages.getState().send(channelId, full, reply?.id, undefined, ttl ? new Date(Date.now() + ttl * 1000) : undefined))) {
        await removeFiles(links);
        return false;
      }
      useMessages.getState().replyTo(channelId, null);
      return true;
    } catch (e) {
      await removeFiles(links);
      useMessages.setState({ error: String(e) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const content = expandEmoji(text.trim(), assetsFor("emoji"));
    if (busy || (!content && files.length === 0)) return;
    const activity = ACTIVITIES[content as keyof typeof ACTIVITIES];
    if (activity) {
      setText("");
      return void sendActivity(channelId, activity);
    }
    // "@gemini domanda", oppure qualunque messaggio nella conversazione con il contatto Gemini:
    // il messaggio parte come gli altri, poi il server pubblica la risposta.
    const toBot = channelId.startsWith("dm-") && !!useData.getState().users[channelId.slice(3)]?.isBot && !content.startsWith("/");
    if ((toBot || /^@gemini\b[\s,:]*\S/i.test(content)) && files.length === 0) {
      const id = crypto.randomUUID();
      if (!(await useMessages.getState().send(channelId, content, reply?.id, id))) return;
      useMessages.getState().replyTo(channelId, null);
      setText("");
      setThinking("Gemini");
      const { data, error } = await supabase.functions.invoke<{ error?: string }>("gemini", { body: { id, dm: channelId.startsWith("dm-") } });
      setThinking("");
      if (error || data?.error) useMessages.setState({ error: data?.error ?? "Gemini non raggiungibile." });
      return;
    }
    const command = runCommand(content);
    if (command && "error" in command) return useMessages.setState({ error: command.error });
    // "/meteo Roma", "/quiz"…: parte come messaggio, poi il server dei bot risponde (i comandi sconosciuti li ignora).
    const botName = !command && files.length === 0 && !channelId.startsWith("dm-") ? /^\/([a-z0-9]{2,20})(?:\s|$)/i.exec(content)?.[1]?.toLowerCase() : undefined;
    if (botName && !LOCAL.has(botName)) {
      const id = crypto.randomUUID();
      if (!(await useMessages.getState().send(channelId, content, reply?.id, id))) return;
      useMessages.getState().replyTo(channelId, null);
      setText("");
      setThinking("Il bot");
      const { data, error } = await supabase.functions.invoke<{ error?: string }>("bots", { body: { id } });
      setThinking("");
      if (error || data?.error) useMessages.setState({ error: data?.error ?? "Il bot non risponde." });
      return;
    }
    // Se l'invio fallisce testo e file restano nel campo.
    const sent = command?.reactions && files.length === 0
      ? await sendPoll(channelId, command.content, command.reactions, reply?.id)
      : await deliver(command?.content ?? content, files);
    if (sent) {
      if (command?.reactions) useMessages.getState().replyTo(channelId, null);
      setText("");
      setFiles([]);
    }
  };

  const schedule = async (at: Date) => {
    const content = expandEmoji(text.trim(), assetsFor("emoji"));
    if (!content) throw new Error("Scrivi prima il messaggio da programmare.");
    if (files.length > 0) throw new Error("Un messaggio programmato non può avere file.");
    if (/^[/@]/.test(content)) throw new Error("Comandi e domande a Gemini non si possono programmare.");
    await scheduleMessage(channelId, content, at);
    setText("");
  };

  // Un vocale non inviato torna tra gli allegati: non si perde.
  const sendVoice = async (file: File) => {
    if (file.size > MAX_FILE || !(await deliver("", [file]))) add([file]);
  };

  return (
    <>
      <TypingLine channelId={channelId} />
      {thinking && <p role="status" className="mx-5 mb-1 text-xs text-zinc-400">{thinking} sta scrivendo…</p>}
      <div className="glass-raised relative z-20 mx-4 mb-4 rounded-2xl px-3 py-2.5 transition-shadow focus-within:border-violet/60 focus-within:shadow-[0_0_28px_-6px_rgb(from_var(--color-violet)_r_g_b/0.8)]">
        {reply && (
          <div className="mb-1 flex items-center gap-2 text-xs text-zinc-400">
            <Reply size={13} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">
              Rispondi a <b>{replyAuthor ?? "Utente"}</b>: {preview(reply.content)}
            </span>
            <IconButton label="Annulla risposta" onClick={() => useMessages.getState().replyTo(channelId, null)}><X size={13} /></IconButton>
          </div>
        )}
        {people.length > 0 && <MentionList people={people} active={active} onPick={mention} />}
        {polling && <PollDialog channelId={channelId} onClose={() => setPolling(false)} />}
        {/^\/[a-z]*$/.test(text) && (
          <ul aria-label="Comandi" className="mb-2 max-h-48 space-y-0.5 overflow-y-auto text-xs">
            {COMMANDS.filter((x) => x.name.startsWith(text)).map((x) => (
              <li key={x.name}>
                <button type="button" onClick={() => {
                    const kind = ACTIVITIES[x.name as keyof typeof ACTIVITIES];
                    if (kind || x.name === "/sondaggio") {
                      setText("");
                      if (kind) void sendActivity(channelId, kind);
                      else setPolling(true);
                      return;
                    }
                    setText(`${x.name} `);
                    input.current?.focus();
                  }} className="w-full rounded-md px-2 py-1 text-left hover:bg-white/10">
                  <b>{x.name}</b> <span className="text-zinc-500">{x.help}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {files.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-3 pt-1.5">
            {files.map((f, i) => (
              <Chip key={`${f.name}-${f.lastModified}-${i}`} file={f} onRemove={() => setFiles((old) => old.filter((x) => x !== f))} />
            ))}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              add(e.target.files ?? []);
              e.target.value = "";
            }}
          />
          <IconButton label="Allega file" onClick={() => picker.current?.click()}><Plus size={17} /></IconButton>
          <textarea
            ref={input}
            rows={1}
            value={text}
            maxLength={MAX}
            readOnly={busy}
            placeholder={busy ? "Invio in corso…" : label}
            aria-label={label}
            onChange={(e) => {
              setText(e.target.value);
              setCaret(e.target.selectionStart);
              setChoice(0);
              if (e.target.value.trim()) typing();
            }}
            onPaste={(e) => {
              if (e.clipboardData.files.length === 0) return;
              e.preventDefault();
              add(e.clipboardData.files);
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
            onKeyDown={(e) => {
              if (people.length > 0) {
                const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
                if (step) {
                  e.preventDefault();
                  return setChoice((active + step + people.length) % people.length);
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  return mention(people[active]!.username);
                }
                if (e.key === "Escape") return setDismissed(at!.start);
              }
              if (e.key === "Escape") useMessages.getState().replyTo(channelId, null);
              // Sulla tastiera del telefono Invio va a capo: si manda col pulsante.
              if (isSubmit(e) && !matchMedia("(pointer: coarse)").matches) {
                e.preventDefault();
                void send();
              }
            }}
            className="field-sizing-content max-h-40 flex-1 resize-none self-center bg-transparent text-[0.9375rem] outline-none! placeholder:text-zinc-500"
          />
          <FeatureMenu channelId={channelId} />
          <EmojiPicker
            label="Emoji"
            icon={<Smile size={17} />}
            onPick={(emoji) => {
              const at = input.current?.selectionStart ?? text.length;
              setText((t) => (t.slice(0, at) + emoji + t.slice(at)).slice(0, MAX));
              input.current?.focus();
            }}
          />
          <GifPicker onPick={(markdown) => !busy && void deliver(markdown, [])} />
          <Recorder key={channelId} onSend={(file) => void sendVoice(file)} />
          <SendOptions ttl={ttl} setTtl={setTtl} onSchedule={schedule} />
          <IconButton label="Invia" onClick={() => void send()}><SendHorizontal size={17} /></IconButton>
        </div>
      </div>
    </>
  );
}
