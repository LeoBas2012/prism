import { File as FileIcon, Plus, Reply, SendHorizontal, Smile, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAX_FILE, removeFiles, uploadAttachment } from "../services/files";
import { expandEmoji } from "../services/emoji";
import { assetsFor } from "../stores/assets";
import { useData } from "../stores/data";
import { useMessages } from "../stores/messages";
import { EmojiPicker } from "./EmojiPicker";
import { GifPicker } from "./GifPicker";
import { IconButton } from "./IconButton";
import { isSubmit, MAX, preview } from "./MessageRow";
import { Recorder } from "./Recorder";
import { TypingLine, useSendTyping } from "./Typing";

const MAX_FILES = 5;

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
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const typing = useSendTyping(channelId);
  const reply = useMessages((s) => s.replies[channelId]);
  const replyAuthor = useData((s) => (reply ? s.users[reply.authorId]?.name : undefined));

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
      if (!(await useMessages.getState().send(channelId, full, reply?.id))) {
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
    // Se l'invio fallisce testo e file restano nel campo.
    if (await deliver(content, files)) {
      setText("");
      setFiles([]);
    }
  };

  // Un vocale non inviato torna tra gli allegati: non si perde.
  const sendVoice = async (file: File) => {
    if (file.size > MAX_FILE || !(await deliver("", [file]))) add([file]);
  };

  return (
    <>
      <TypingLine channelId={channelId} />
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
              if (e.target.value.trim()) typing();
            }}
            onPaste={(e) => {
              if (e.clipboardData.files.length === 0) return;
              e.preventDefault();
              add(e.clipboardData.files);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") useMessages.getState().replyTo(channelId, null);
              if (isSubmit(e)) {
                e.preventDefault();
                void send();
              }
            }}
            className="field-sizing-content max-h-40 flex-1 resize-none self-center bg-transparent text-[15px] outline-none! placeholder:text-zinc-500"
          />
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
          <IconButton label="Invia" onClick={() => void send()}><SendHorizontal size={17} /></IconButton>
        </div>
      </div>
    </>
  );
}
