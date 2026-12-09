import { motion } from "framer-motion";
import { type FormEvent, type ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "../stores/app";
import { createChannel, createServer, deleteServer, joinServer, regenerateInvite, removeMember, HOME, useData } from "../stores/data";
import { addFriend } from "../stores/friends";
import { can } from "../services/roles";
import { createRole, deleteChannel, deleteRole, setChannelAccess, setChannelWriters, setServerIcon, setSlowmode, setStage, updateRole } from "../stores/manage";
import { ModerationDialog } from "./ModerationDialog";
import { CommunityDialog, TemplateForm } from "./CommunityDialog";
import { DiscoverDialog, EventsDialog, LeaderboardDialog } from "./CommunityViews";
import type { Channel, Role, Server } from "../types";
import { AssetsDialog } from "./AssetsDialog";
import { field, fileInput, primary } from "./AuthScreen";
import { Avatar } from "./Avatar";
import { DangerButton } from "./DangerButton";
import { ImportDiscordDialog } from "./ImportDiscord";
import { WebhooksDialog } from "./WebhooksDialog";

/** `fade`: la finestra si fa quasi trasparente, per vedere i cambiamenti dietro mentre si muove uno slider. */
export function Modal({ title, onClose, children, className = "w-80 space-y-3 p-5", fade = false }: { title: string; onClose: () => void; children: ReactNode; className?: string; fade?: boolean }) {
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={`fixed inset-0 z-40 grid place-items-center transition-[background-color,backdrop-filter] duration-200 ${fade ? "bg-transparent backdrop-blur-none" : "bg-black/50 backdrop-blur-md"}`}
      onMouseDown={onClose}
      // preventDefault: Esc già usato dentro (es. scelta del tasto push-to-talk).
      onKeyDown={(e) => e.key === "Escape" && !e.defaultPrevented && onClose()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: fade ? 0.4 : 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 32 }}
        onMouseDown={(e) => e.stopPropagation()}
        className={`glass-raised relative rounded-2xl ${className}`}
      >
        <h2 className="font-display font-semibold">{title}</h2>
        {children}
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/** Un campo e un pulsante; chi chiama chiude il dialogo solo se l'azione riesce. */
function Form(props: { label: string; action: string; autoFocus?: boolean; children?: ReactNode; onSubmit: (value: string) => Promise<void> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("value")).trim();
    if (!value) return;
    setBusy(true);
    try {
      await props.onSubmit(value);
    } catch (err) {
      setError(String(err));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <input name="value" required maxLength={50} autoFocus={props.autoFocus} placeholder={props.label} aria-label={props.label} className={field} />
      {props.children}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <button disabled={busy} className={primary}>{props.action}</button>
    </form>
  );
}

export function AddFriendDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Aggiungi un amico" onClose={onClose}>
      <p className="text-xs text-zinc-400">Scrivi il suo nome utente esatto.</p>
      <Form label="Nome utente" action="Invia richiesta" autoFocus onSubmit={async (v) => { await addFriend(v); onClose(); }} />
    </Modal>
  );
}

export function AddServerDialog({ onClose }: { onClose: () => void }) {
  const [importing, setImporting] = useState(false);
  const [discover, setDiscover] = useState(false);
  if (importing) return <ImportDiscordDialog onClose={onClose} />;
  if (discover) return <DiscoverDialog onClose={onClose} />;
  const enter = (id: string) => {
    useApp.getState().selectServer(id);
    onClose();
  };
  return (
    <Modal title="Aggiungi un server" onClose={onClose}>
      <Form label="Nome del nuovo server" action="Crea server" autoFocus onSubmit={async (v) => enter(await createServer(v))} />
      <hr className="border-white/10" />
      <Form label="Codice invito" action="Entra con il codice" onSubmit={async (v) => enter(await joinServer(v))} />
      <hr className="border-white/10" />
      <button className={primary} onClick={() => setDiscover(true)}>Esplora server pubblici</button>
      <hr className="border-white/10" />
      <TemplateForm onDone={enter} />
      <hr className="border-white/10" />
      <button className={primary} onClick={() => setImporting(true)}>Importa da Discord</button>
    </Modal>
  );
}

export function AddChannelDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const [kind, setKind] = useState<"text" | "voice" | "forum" | "community">("text");
  return (
    <Modal title="Nuovo canale" onClose={onClose}>
      <Form
        label="Nome del canale"
        action="Crea canale"
        autoFocus
        onSubmit={async (name) => {
          const id = await createChannel(server.id, name, kind === "community" ? "text" : kind);
          // Community: gli altri leggono e reagiscono; chi può scrivere si sceglie nei permessi del canale.
          if (kind === "community") await setChannelWriters(server.id, id, true, []);
          useApp.getState().openChannel(server.id, id);
          onClose();
        }}
      >
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {(["text", "voice", "forum", "community"] as const).map((k) => (
            <label key={k} className="flex items-center gap-1.5">
              <input type="radio" checked={kind === k} onChange={() => setKind(k)} className="accent-violet" />
              {k === "text" ? "Testuale" : k === "voice" ? "Vocale" : k === "forum" ? "Forum" : "Community"}
            </label>
          ))}
        </div>
      </Form>
    </Modal>
  );
}

export function InviteDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const owner = useData((s) => s.me.id === server.ownerId);
  return (
    <Modal title={`Invita in ${server.name}`} onClose={onClose}>
      <p className="text-sm text-zinc-400">Manda questo codice agli amici: lo inseriscono premendo + nella barra dei server. Chi si registra da solo ha un server suo.</p>
      <code className="block rounded-lg bg-black/40 py-2 text-center text-lg tracking-widest select-text">{server.inviteCode}</code>
      <button autoFocus className={primary} onClick={() => void navigator.clipboard.writeText(server.inviteCode).then(() => setCopied(true))}>
        {copied ? "Copiato" : "Copia codice"}
      </button>
      {owner && (
        <DangerButton
          label="Rigenera codice"
          confirm="Il vecchio codice smetterà di funzionare: confermi?"
          action={async () => {
            await regenerateInvite(server.id);
            setCopied(false);
          }}
        />
      )}
    </Modal>
  );
}

export function ServerDialog({ server, onClose }: { server: Server; onClose: () => void }) {
  const myId = useData((s) => s.me.id);
  const owner = server.ownerId === myId;
  const [roles, setRoles] = useState(false);
  const done = () => {
    useApp.getState().selectServer(HOME);
    onClose();
  };
  const [assets, setAssets] = useState(false);
  const [hooks, setHooks] = useState(false);
  const [discord, setDiscord] = useState(false);
  const [moderation, setModeration] = useState(false);
  const [view, setView] = useState<"community" | "events" | "levels" | null>(null);
  const moderates = owner || (["canDelete", "canViewLog", "canBan"] as const).some((p) => can(server, myId, p));
  if (view === "community") return <CommunityDialog server={server} onClose={onClose} />;
  if (view === "events") return <EventsDialog server={server} onClose={onClose} />;
  if (view === "levels") return <LeaderboardDialog server={server} onClose={onClose} />;
  if (moderation) return <ModerationDialog server={server} onClose={onClose} />;
  if (discord) return <ImportDiscordDialog server={server.id} onClose={onClose} />;
  if (hooks) return <WebhooksDialog server={server} onClose={onClose} />;
  if (roles) return <RolesDialog server={server} onClose={onClose} />;
  if (assets) return <AssetsDialog server={server} onClose={onClose} />;
  return (
    <Modal title={server.name} onClose={onClose}>
      {owner && <ServerIcon id={server.id} />}
      <button className={primary} onClick={() => setAssets(true)}>Emoji, sticker e suoni</button>
      <button className={primary} onClick={() => setView("events")}>Eventi</button>
      {server.levelsEnabled && <button className={primary} onClick={() => setView("levels")}>Classifica</button>}
      {owner && <button className={primary} onClick={() => setView("community")}>Community</button>}
      {owner && <button className={primary} onClick={() => setRoles(true)}>Gestisci ruoli</button>}
      {moderates && <button className={primary} onClick={() => setModeration(true)}>Moderazione</button>}
      {owner && <button className={primary} onClick={() => setHooks(true)}>Webhook (bot)</button>}
      {owner && <button className={primary} onClick={() => setDiscord(true)}>Aggiungi canali da Discord</button>}
      <p className="text-sm text-zinc-400">
        {owner ? "Eliminando il server cancelli per tutti canali e messaggi. Non si può annullare." : "Per rientrare ti servirà un codice invito."}
      </p>
      <DangerButton
        label={owner ? "Elimina server" : "Esci dal server"}
        confirm={owner ? "Sì, elimina definitivamente" : "Sì, esci"}
        action={async () => {
          await (owner ? deleteServer(server.id) : removeMember(server.id, myId));
          done();
        }}
      />
    </Modal>
  );
}

function ServerIcon({ id }: { id: string }) {
  const icon = useData((s) => s.servers.find((x) => x.id === id)?.icon);
  const [state, setState] = useState("");
  const change = (file: File | null) => {
    setState("Carico…");
    setServerIcon(id, file).then(() => setState(""), (e) => setState(String(e)));
  };
  return (
    <div className="space-y-1.5">
      <label className="block text-sm">
        Immagine del server (anche GIF)
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => e.target.files?.[0] && change(e.target.files[0])} className={`${fileInput} mt-1`} />
      </label>
      {icon && <button className="text-xs text-zinc-400 underline" onClick={() => change(null)}>Togli immagine</button>}
      {state && <p role="status" className="text-xs text-zinc-400">{state}</p>}
    </div>
  );
}

function RoleRow({ server, role, run }: { server: Server; role: Role; run: (op: Promise<void>) => void }) {
  const save = (patch: Partial<Role>) => run(updateRole(server.id, { ...role, ...patch }));
  return (
    <li className="space-y-1.5 rounded-xl border border-white/10 p-2">
      <div className="flex items-center gap-2">
        <input type="color" defaultValue={role.color} aria-label={`Colore di ${role.name}`} onBlur={(e) => e.target.value !== role.color && save({ color: e.target.value })} className="size-7 shrink-0 bg-transparent" />
        <input
          defaultValue={role.name}
          maxLength={30}
          aria-label="Nome del ruolo"
          onBlur={(e) => e.target.value.trim() && e.target.value !== role.name && save({ name: e.target.value.trim() })}
          className={field}
        />
      </div>
      {(
        [
          ["canPin", "Può fissare messaggi"],
          ["canManageChannels", "Può creare e riordinare canali, e usare la modalità lenta"],
          ["canDelete", "Può eliminare i messaggi degli altri e leggere le segnalazioni"],
          ["canTimeout", "Può silenziare e approvare i membri"],
          ["canKick", "Può espellere"],
          ["canBan", "Può bandire e riammettere"],
          ["canViewLog", "Può vedere il registro delle azioni"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={role[key]} onChange={(e) => save({ [key]: e.target.checked })} className="accent-violet" />
          {label}
        </label>
      ))}
      <DangerButton label="Elimina ruolo" confirm="Confermi?" action={() => deleteRole(server.id, role.id)} />
    </li>
  );
}

function RolesDialog({ server: initial, onClose }: { server: Server; onClose: () => void }) {
  const server = useData((s) => s.servers.find((x) => x.id === initial.id)) ?? initial;
  const [error, setError] = useState("");
  const [color, setColor] = useState("#38bdf8");
  const run = (op: Promise<void>) => {
    setError("");
    op.catch((e) => setError(String(e)));
  };
  return (
    <Modal title={`Ruoli di ${server.name}`} onClose={onClose}>
      <p className="text-xs text-zinc-400">Si assegnano cliccando un membro nella lista a destra. Il primo ruolo dà il colore al nome.</p>
      {server.roles.length > 0 && (
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {server.roles.map((r) => <RoleRow key={r.id} server={server} role={r} run={run} />)}
        </ul>
      )}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <div className="flex items-start gap-2">
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Colore del nuovo ruolo" className="mt-1 size-7 shrink-0 bg-transparent" />
        <div className="flex-1">
          {/* La chiave svuota il campo dopo ogni ruolo creato. */}
          <Form key={server.roles.length} label="Nome del nuovo ruolo" action="Crea ruolo" onSubmit={(name) => createRole(server.id, name, color)} />
        </div>
      </div>
    </Modal>
  );
}

const SLOW: [number, string][] = [[0, "Spenta"], [5, "5 secondi"], [10, "10 secondi"], [30, "30 secondi"], [60, "1 minuto"], [300, "5 minuti"], [3600, "1 ora"]];

export function ChannelAccessDialog({ server, channel, onClose }: { server: Server; channel: Channel; onClose: () => void }) {
  const users = useData((s) => s.users);
  const [isPrivate, setPrivate] = useState(!!channel.isPrivate);
  const [roles, setRoles] = useState(channel.allowedRoleIds ?? []);
  const [members, setMembers] = useState(channel.allowedUserIds ?? []);
  const [error, setError] = useState("");
  const owner = server.ownerId === useData.getState().me.id;
  const community = !!channel.isCommunity; // si sceglie alla creazione del canale
  const [writers, setWriters] = useState(channel.writerIds ?? []);
  const [writerRoles, setWriterRoles] = useState(channel.writerRoleIds ?? []);
  const [slow, setSlow] = useState(channel.slowmode ?? 0);
  const [stage, setStageOn] = useState(!!channel.isStage);
  const writable = channel.kind === "text" || channel.kind === "forum";
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  // Chi può solo gestire i canali (non il proprietario) cambia la modalità lenta e li elimina; visibilità e chi scrive restano al proprietario.
  const save = () =>
    (owner ? setChannelAccess(server.id, channel.id, isPrivate, roles, members) : Promise.resolve())
      .then(async () => {
        if (owner && writable) await setChannelWriters(server.id, channel.id, community, writers, writerRoles);
        if (writable && slow !== (channel.slowmode ?? 0)) await setSlowmode(server.id, channel.id, slow);
        if (channel.kind === "voice" && stage !== !!channel.isStage) await setStage(server.id, channel.id, stage);
      })
      .then(onClose, (e) => setError(String(e)));
  return (
    <Modal title={`Permessi di ${channel.name}`} onClose={onClose}>
      {channel.kind === "voice" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={stage} onChange={(e) => setStageOn(e.target.checked)} className="accent-violet" />
          Palco: parlano solo gli speaker
        </label>
      )}
      {owner && <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" autoFocus checked={isPrivate} onChange={(e) => setPrivate(e.target.checked)} className="accent-violet" />
        Canale privato
      </label>}
      {owner && isPrivate && (
        <div className="max-h-64 space-y-1.5 overflow-y-auto">
          <p className="text-xs text-zinc-400">Tu lo vedi sempre. Scegli ruoli o persone:</p>
          {server.roles.map((r) => (
            <label key={r.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={roles.includes(r.id)} onChange={() => setRoles(flip(roles, r.id))} className="accent-violet" />
              <span className="size-2 rounded-full" style={{ background: r.color }} /> {r.name}
            </label>
          ))}
          {server.memberIds.flatMap((id) => (id !== server.ownerId && users[id]) || []).map((u) => (
            <label key={u.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={members.includes(u.id)} onChange={() => setMembers(flip(members, u.id))} className="accent-violet" />
              <Avatar user={u} size={20} /> {u.name}
            </label>
          ))}
        </div>
      )}
      {owner && writable && community && (
        <div className="max-h-40 space-y-1.5 overflow-y-auto">
          <p className="text-xs text-zinc-400">Tu scrivi sempre. Chi altro può scrivere?</p>
          {server.roles.map((r) => (
            <label key={r.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={writerRoles.includes(r.id)} onChange={() => setWriterRoles(flip(writerRoles, r.id))} className="accent-violet" />
              <span className="size-2 rounded-full" style={{ background: r.color }} /> {r.name}
            </label>
          ))}
          {server.memberIds.flatMap((id) => (id !== server.ownerId && users[id]) || []).map((u) => (
            <label key={u.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={writers.includes(u.id)} onChange={() => setWriters(flip(writers, u.id))} className="accent-violet" />
              <Avatar user={u} size={20} /> {u.name}
            </label>
          ))}
        </div>
      )}
      {writable && (
        <label className="block text-sm">
          Modalità lenta
          <select value={slow} onChange={(e) => setSlow(Number(e.target.value))} className={`${field} mt-1`}>
            {SLOW.map(([seconds, label]) => (
              <option key={seconds} value={seconds} className="bg-slab">{label}</option>
            ))}
          </select>
          <span className="block text-xs text-zinc-500">Chi scrive deve aspettare tra un messaggio e l’altro. Proprietario e moderatori no.</span>
        </label>
      )}
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <button className={primary} onClick={() => void save()}>Salva</button>
      <DangerButton
        label="Elimina canale"
        confirm={`Confermi? Cancelli per tutti ${channel.name} e i suoi messaggi`}
        action={async () => {
          await deleteChannel(server.id, channel.id);
          onClose();
        }}
      />
    </Modal>
  );
}
