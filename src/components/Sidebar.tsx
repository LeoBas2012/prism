import { AnimatePresence, motion } from "framer-motion";
import { Hash, HeadphoneOff, Headphones, Ellipsis, LogOut, Mic, MicOff, PhoneOff, Plus, Settings, UserPlus, Volume2 } from "lucide-react";
import { useState } from "react";
import { supabase } from "../services/supabase";
import { channelsOf, useApp, useCurrent } from "../stores/app";
import { setAvatar, useData } from "../stores/data";
import { useVoice } from "../stores/voice";
import type { Channel } from "../types";
import { Avatar } from "./Avatar";
import { DeviceSelect } from "./DeviceSelect";
import { AddChannelDialog, InviteDialog, ServerDialog } from "./Dialogs";
import { IconButton } from "./IconButton";

function ChannelRow({ channel, active }: { channel: Channel; active: boolean }) {
  const { server } = useCurrent();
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
    <li>
      <button
        onClick={click}
        aria-current={active}
        className={`relative flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors ${
          active ? "text-white" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
        }`}
      >
        {active && (
          <motion.span
            layoutId="channel-active"
            className="absolute inset-0 rounded-lg border border-violet/40 bg-violet/20 shadow-[0_0_18px_-4px_rgb(139_92_246/0.7)]"
          />
        )}
        <span className="relative flex min-w-0 items-center gap-2">
          {peer ? <Avatar user={peer} size={28} status /> : channel.kind === "voice" ? <Volume2 size={16} /> : <Hash size={16} />}
          <span className="truncate">{channel.name}</span>
        </span>
      </button>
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
  if (!server || !channel) return null;
  return (
    <div className="glass-raised mx-2 mb-2 flex items-center rounded-xl px-3 py-2">
      <button className="min-w-0 flex-1 text-left" onClick={() => open(server.id, channel.id)}>
        <p className={`text-xs font-semibold ${connected ? "text-emerald-400" : "text-amber-400"}`}>
          {connected ? "Voce connessa" : "Connessione…"}
        </p>
        <p className="truncate text-xs text-zinc-400">{channel.name} · {server.name}</p>
      </button>
      <IconButton label="Disconnetti" onClick={() => void leave()}><PhoneOff size={16} /></IconButton>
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
            className="glass-raised absolute right-0 bottom-full left-0 mb-2 rounded-xl p-3"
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
            <DeviceSelect kind="audioinput" label="Microfono" />
            <DeviceSelect kind="audiooutput" label="Uscita audio" />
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
        <Avatar user={me} size={32} />
        <p className="ml-1 min-w-0 flex-1 truncate text-sm font-semibold">{me.name}</p>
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
        {server.ownerId === myId && <IconButton label="Crea canale" onClick={() => setDialog("channel")}><Plus size={17} /></IconButton>}
        {server.ownerId && <IconButton label="Opzioni server" onClick={() => setDialog("server")}><Ellipsis size={17} /></IconButton>}
      </header>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {server.categories.map((category) => (
          <section key={category.name} className="mb-4">
            <h2 className="px-2 pb-1 text-xs font-semibold text-zinc-500">{category.name}</h2>
            <ul className="space-y-0.5">
              {category.channels.map((c) => (
                <ChannelRow key={c.id} channel={c} active={c.id === channel?.id} />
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
