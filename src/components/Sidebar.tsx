import { AnimatePresence, motion } from "framer-motion";
import { Hash, HeadphoneOff, Headphones, Ellipsis, Lock, LogOut, Mic, MicOff, PhoneOff, Plus, Settings, UserPlus, Volume2 } from "lucide-react";
import { useState } from "react";
import { supabase } from "../services/supabase";
import { channelsOf, useApp, useCurrent } from "../stores/app";
import { can, STATUS } from "../services/roles";
import { HOME, setAvatar, useData } from "../stores/data";
import { reorderChannels, updateProfile } from "../stores/manage";
import { useMessages } from "../stores/messages";
import { useCalls } from "../stores/calls";
import { useUnread } from "../stores/unread";
import { useVoice } from "../stores/voice";
import type { Channel, StatusType } from "../types";
import { Appearance } from "./Appearance";
import { Avatar } from "./Avatar";
import { DeviceSelect } from "./DeviceSelect";
import { AddChannelDialog, ChannelAccessDialog, InviteDialog, ServerDialog } from "./Dialogs";
import { IconButton } from "./IconButton";
import { VoiceSettings } from "./VoiceSettings";

/** Trascinamento: sposta `from` al posto di `to`, solo tra canali dello stesso tipo. */
function move(serverId: string, list: Channel[], from: string, to: string) {
  const ids = list.map((c) => c.id);
  const at = ids.indexOf(to);
  if (from === to || at < 0 || !ids.includes(from)) return;
  ids.splice(ids.indexOf(from), 1);
  ids.splice(at, 0, from);
  reorderChannels(serverId, ids).catch((e) => useMessages.setState({ error: String(e) }));
}

function ChannelRow({ channel, active, siblings }: { channel: Channel; active: boolean; siblings: Channel[] }) {
  const { server } = useCurrent();
  const myId = useData((s) => s.me.id);
  const draggable = channel.kind !== "dm" && can(server, myId, "canManageChannels");
  const [access, setAccess] = useState(false);
  const unread = useUnread((s) => !!s.byChannel[channel.id]) && !active;
  const open = useApp((s) => s.openChannel);
  const users = useData((s) => s.users);
  const peer = channel.kind === "dm" ? users[channel.id.slice(3)] : undefined;
  const live = useVoice((s) => (s.connected && s.channelId === channel.id ? s.people : null));
  const announced = useData((s) => s.voice[channel.id]);
  const people = live ?? announced;
  const click = () => {
    open(server.id, channel.id);
    if (channel.kind === "voice") void useVoice.getState().join(channel.id);
  };
  return (
    <li
      className="group relative"
      draggable={draggable}
      onDragStart={(e) => e.dataTransfer.setData("prism/channel", channel.id)}
      onDragOver={(e) => draggable && e.dataTransfer.types.includes("prism/channel") && e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        move(server.id, siblings, e.dataTransfer.getData("prism/channel"), channel.id);
      }}
    >
      <button
        onClick={click}
        aria-current={active}
        className={`relative flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors ${
          active ? "text-white" : unread ? "font-semibold text-white hover:bg-white/5" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
        }`}
      >
        {active && (
          <motion.span
            layoutId="channel-active"
            className="absolute inset-0 rounded-lg border border-violet/40 bg-violet/20 shadow-[0_0_18px_-4px_rgb(from_var(--color-violet)_r_g_b/0.7)]"
          />
        )}
        <span className="relative flex min-w-0 items-center gap-2">
          {peer ? <Avatar user={peer} size={28} status /> : channel.kind === "voice" ? <Volume2 size={16} /> : <Hash size={16} />}
          <span className="truncate">{channel.name}</span>
          {channel.isPrivate && <Lock size={11} className="shrink-0 text-zinc-500" aria-label="Privato" />}
        </span>
        {unread && <span role="img" aria-label="Non letti" className="relative ml-auto size-2 shrink-0 rounded-full bg-violet shadow-[0_0_10px_2px_rgb(from_var(--color-violet)_r_g_b/0.9)]" />}
      </button>
      {server.ownerId === myId && channel.kind !== "dm" && (
        <span className="absolute top-0.5 right-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
          <IconButton label={`Chi vede ${channel.name}`} onClick={() => setAccess(true)}><Settings size={13} /></IconButton>
        </span>
      )}
      {access && <ChannelAccessDialog server={server} channel={channel} onClose={() => setAccess(false)} />}
      {people && people.length > 0 && (
        <ul className="my-1 ml-7 space-y-1">
          {people.map((id) => {
            const user = users[id];
            return user && (
              <li key={id} className="flex items-center gap-2 text-xs text-zinc-400">
                <Avatar user={user} size={20} /> {user.name}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

function VoiceStatus() {
  const { channelId, connected, leave } = useVoice();
  const servers = useData((s) => s.servers);
  const open = useApp((s) => s.openChannel);
  const server = servers.find((s) => channelsOf(s).some((c) => c.id === channelId));
  const channel = server && channelsOf(server).find((c) => c.id === channelId);
  const call = useCalls((s) => s.call);
  const peer = useData((s) => (call ? s.users[call.peerId] : undefined));
  const inCall = !!channelId?.startsWith("call-") && !!call && !!peer;
  if (!inCall && (!server || !channel)) return null;
  const target = inCall ? { server: HOME, channel: `dm-${call.peerId}`, label: `Chiamata con ${peer.name}` } : { server: server!.id, channel: channel!.id, label: `${channel!.name} · ${server!.name}` };
  return (
    <div className="glass-raised mx-2 mb-2 flex items-center rounded-xl px-3 py-2">
      <button className="min-w-0 flex-1 text-left" onClick={() => open(target.server, target.channel)}>
        <p className={`text-xs font-semibold ${connected ? "text-emerald-400" : "text-amber-400"}`}>
          {connected ? "Voce connessa" : "Connessione…"}
        </p>
        <p className="truncate text-xs text-zinc-400">{target.label}</p>
      </button>
      <IconButton label="Disconnetti" onClick={() => void leave()}><PhoneOff size={16} /></IconButton>
    </div>
  );
}

/** Stato, messaggio di stato e bio. I campi di testo si salvano quando li si lascia. */
function Profile() {
  const me = useData((s) => s.me);
  const [error, setError] = useState("");
  const save = (patch: Parameters<typeof updateProfile>[0]) => {
    setError("");
    updateProfile(patch).catch((e) => setError(String(e)));
  };
  const input = "w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm outline-none focus:border-violet";
  return (
    <div className="mb-3 space-y-2">
      <select value={me.status ?? "online"} aria-label="Stato" onChange={(e) => save({ status_type: e.target.value as StatusType })} className={input}>
        {(["online", "idle", "dnd", "invisible"] as const).map((k) => (
          <option key={k} value={k} className="bg-slab">{STATUS[k].label}</option>
        ))}
      </select>
      <input
        defaultValue={me.customStatus}
        maxLength={100}
        placeholder="Messaggio di stato"
        aria-label="Messaggio di stato"
        onBlur={(e) => e.target.value !== me.customStatus && save({ custom_status: e.target.value.trim() })}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={input}
      />
      <textarea
        defaultValue={me.bio}
        maxLength={300}
        rows={2}
        placeholder="Bio"
        aria-label="Bio"
        onBlur={(e) => e.target.value !== me.bio && save({ bio: e.target.value.trim() })}
        className={`${input} resize-none`}
      />
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

function UserBar() {
  const { muted, deafened, sounds, ambientGlow, toggle } = useApp();
  const me = useData((s) => s.me);
  const [settings, setSettings] = useState(false);
  const [upload, setUpload] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <div className="relative mx-2 mb-2">
      <AnimatePresence>
        {settings && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="glass-raised absolute right-0 bottom-full left-0 z-20 mb-2 bg-slab/95! max-h-[calc(100vh-9rem)] overflow-y-auto rounded-xl p-3"
          >
            <label className="mb-3 flex cursor-pointer items-center gap-3 text-sm hover:text-white">
              <Avatar user={me} size={40} />
              {upload.busy ? "Caricamento…" : "Cambia avatar"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="sr-only"
                disabled={upload.busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setUpload({ busy: true });
                  setAvatar(file).then(
                    () => setUpload({}),
                    (err) => setUpload({ error: String(err) }),
                  );
                }}
              />
            </label>
            {upload.error && <p role="alert" className="mb-2 text-xs text-rose-400">{upload.error}</p>}
            <Profile />
            <DeviceSelect kind="audioinput" label="Microfono" />
            <DeviceSelect kind="audiooutput" label="Uscita audio" />
            <VoiceSettings />
            <Appearance />
            <label className="mb-2 flex items-center justify-between text-sm">
              Suoni
              <input type="checkbox" checked={sounds} onChange={() => toggle("sounds")} className="accent-violet" />
            </label>
            <label className="flex items-center justify-between text-sm">
              Bagliori ambientali
              <input type="checkbox" checked={ambientGlow} onChange={() => toggle("ambientGlow")} className="accent-violet" />
            </label>
            <button onClick={() => void supabase.auth.signOut()} className="mt-3 flex items-center gap-2 text-sm text-rose-400 hover:text-rose-300">
              <LogOut size={14} /> Esci dall’account
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="glass-raised flex items-center gap-1 rounded-full py-1.5 pr-2 pl-1.5">
        <Avatar user={me} size={32} status />
        <p className="ml-1 min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{me.name}</span>
          <span className="block truncate text-[11px] text-zinc-500">{me.customStatus || STATUS[me.status ?? "online"].label}</span>
        </p>
        <IconButton label={muted ? "Attiva microfono" : "Disattiva microfono"} pressed={muted} onClick={() => toggle("muted")}>
          {muted ? <MicOff size={16} /> : <Mic size={16} />}
        </IconButton>
        <IconButton label={deafened ? "Riattiva audio" : "Disattiva audio"} pressed={deafened} onClick={() => toggle("deafened")}>
          {deafened ? <HeadphoneOff size={16} /> : <Headphones size={16} />}
        </IconButton>
        <IconButton label="Impostazioni" onClick={() => setSettings((v) => !v)}><Settings size={16} /></IconButton>
      </div>
    </div>
  );
}

export function Sidebar() {
  const { server, channel } = useCurrent();
  const myId = useData((s) => s.me.id);
  // Legato al server: se quello sparisce (espulsione), il dialogo non passa a un altro.
  const [open, setOpen] = useState<{ kind: "channel" | "invite" | "server"; serverId: string } | null>(null);
  const dialog = open?.serverId === server.id ? open.kind : null;
  const setDialog = (kind: "channel" | "invite" | "server" | null) => setOpen(kind && { kind, serverId: server.id });
  return (
    <aside className="glass flex w-64 shrink-0 flex-col border-y-0">
      <header className="flex h-13 shrink-0 items-center gap-1 border-b border-white/10 px-3">
        <h1 className="mr-auto truncate pl-1 font-display text-sm font-semibold">{server.name}</h1>
        {server.ownerId && <IconButton label="Invita amici" onClick={() => setDialog("invite")}><UserPlus size={16} /></IconButton>}
        {server.ownerId && can(server, myId, "canManageChannels") && <IconButton label="Crea canale" onClick={() => setDialog("channel")}><Plus size={17} /></IconButton>}
        {server.ownerId && <IconButton label="Opzioni server" onClick={() => setDialog("server")}><Ellipsis size={17} /></IconButton>}
      </header>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {server.categories.map((category) => (
          <section key={category.name} className="mb-4">
            <h2 className="px-2 pb-1 text-xs font-semibold text-zinc-500">{category.name}</h2>
            <ul className="space-y-0.5">
              {category.channels.map((c) => (
                <ChannelRow key={c.id} channel={c} active={c.id === channel?.id} siblings={category.channels} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <VoiceStatus />
      <UserBar />
      {dialog === "channel" && <AddChannelDialog server={server} onClose={() => setDialog(null)} />}
      {dialog === "invite" && <InviteDialog server={server} onClose={() => setDialog(null)} />}
      {dialog === "server" && <ServerDialog server={server} onClose={() => setDialog(null)} />}
    </aside>
  );
}
