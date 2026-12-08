import type { RealtimeChannel } from "@supabase/supabase-js";
import { useEffect, useRef } from "react";
import { supabase } from "../services/supabase";
import { asMember } from "../services/roles";
import { channelsOf, useCurrent } from "../stores/app";
import { serverChannel, useData } from "../stores/data";
import { receiveTyping, useTyping } from "../stores/typing";

/** Restituisce la funzione da chiamare a ogni battuta (invia al massimo ogni 2 secondi). */
export function useSendTyping(channelId: string): () => void {
  const myId = useData((s) => s.me.id);
  const servers = useData((s) => s.servers);
  const dm = useRef<RealtimeChannel | null>(null);
  const last = useRef(0);
  const peer = channelId.startsWith("dm-") ? channelId.slice(3) : null;

  // I messaggi diretti hanno un canale privato per la coppia, aperto finché si guarda la conversazione.
  useEffect(() => {
    if (!peer) return;
    const channel = supabase.channel(`dm:${[myId, peer].sort().join(":")}`, { config: { private: true } });
    channel.on("broadcast", { event: "typing" }, () => receiveTyping(channelId, peer)).subscribe();
    dm.current = channel;
    return () => {
      dm.current = null;
      void supabase.removeChannel(channel);
    };
  }, [channelId, myId, peer]);

  return () => {
    if (Date.now() - last.current < 2000 || useData.getState().me.status === "invisible") return;
    const server = servers.find((s) => channelsOf(s).some((c) => c.id === channelId));
    const target = peer ? dm.current : server && serverChannel(server.id);
    if (target?.state !== "joined") return;
    last.current = Date.now();
    void target.send({ type: "broadcast", event: "typing", payload: { channelId, userId: myId } });
  };
}

export function TypingLine({ channelId }: { channelId: string }) {
  const ids = useTyping((s) => s.byChannel[channelId]);
  const users = useData((s) => s.users);
  const { server } = useCurrent();
  const names = (ids ?? []).map((id) => (users[id] ? asMember(server, users[id]).name : "Qualcuno"));
  const text =
    names.length === 0 ? "" : names.length === 1 ? `${names[0]} sta scrivendo…` : names.length === 2 ? `${names.join(" e ")} stanno scrivendo…` : "Più persone stanno scrivendo…";
  // Altezza fissa: la comparsa non sposta i messaggi.
  return <p aria-live="polite" className="h-5 truncate px-6 text-xs text-zinc-400">{text}</p>;
}
