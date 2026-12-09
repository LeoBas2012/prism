import { AnimatePresence, MotionConfig } from "framer-motion";
import { useEffect, useState } from "react";
import { AuthScreen } from "./components/AuthScreen";
import { MfaScreen } from "./components/Security";
import { CallBanner } from "./components/CallBanner";
import { Chat } from "./components/Chat";
import { CommandPalette } from "./components/CommandPalette";
import { MemberList } from "./components/MemberList";
import { ServerRail } from "./components/ServerRail";
import { Sidebar } from "./components/Sidebar";
import { ForumPanel } from "./components/Threads";
import { Titlebar } from "./components/Titlebar";
import { VoicePanel } from "./components/VoicePanel";
import { WatchPlayer } from "./components/Watch";
import { supabase } from "./services/supabase";
import { useApp, useCurrent } from "./stores/app";
import { roomOf, subscribeCalls, useCalls } from "./stores/calls";
import { useData } from "./stores/data";
import { subscribeFriends } from "./stores/friends";
import { subscribeRealtime } from "./stores/messages";
import { needsMfa, registerDevice } from "./stores/security";

let started = false;

/** `null` finché non si sa se c'è una sessione salvata. */
function useSignedIn() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  // Con la 2FA attiva, dopo la password serve il codice: finché non c'è l'app resta chiusa.
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Uscendo si riparte da zero: nessun dato dell'account precedente resta in memoria.
      if (event === "SIGNED_OUT") return location.reload();
      setSignedIn(!!session);
      if (session) {
        // Fuori dal callback: chiamare Supabase qui dentro blocca l'autenticazione.
        setTimeout(() => void needsMfa().then((need) => {
          setLocked(need);
          if (need || started) return;
          started = true;
          registerDevice();
          void useData.getState().load().then(() => {
            subscribeRealtime();
            subscribeCalls();
            subscribeFriends();
          });
        }));
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return { signedIn, locked };
}

function Workspace() {
  const { server, channel } = useCurrent();
  const showMembers = useApp((s) => s.showMembers);
  const navOpen = useApp((s) => s.navOpen);
  const toggle = useApp((s) => s.toggle);
  const mirrored = useApp((s) => s.look.sidebarRight);
  const ready = useData((s) => s.me.id !== "");
  const error = useData((s) => s.error);
  const call = useCalls((s) => s.call);

  if (!ready) return <p className="m-auto text-sm text-zinc-400">{error ?? "Caricamento…"}</p>;

  return (
    <div data-nav={navOpen || !channel ? "open" : "closed"} className={`workspace flex min-h-0 flex-1 ${mirrored ? "flex-row-reverse" : ""}`}>
      <ServerRail />
      <Sidebar />
      {!channel ? (
        <main className="grid flex-1 place-items-center bg-black/30 p-8 text-center text-sm text-zinc-400">
          Crea un server o entra con un codice invito premendo + a sinistra.
        </main>
      ) : channel.kind === "forum" ? (
        <ForumPanel key={channel.id} channel={channel} />
      ) : channel.kind === "voice" ? (
        <VoicePanel channel={channel} />
      ) : call && channel.id === `dm-${call.peerId}` && (!call.incoming || call.accepted) ? (
        // In chiamata con questa persona: video sopra, conversazione sotto.
        <div className="flex min-w-0 flex-1 flex-col [&>main:first-child]:flex-[3] [&>main:last-child]:flex-[2]">
          <VoicePanel channel={{ id: roomOf(call.id), name: channel.name, kind: "voice" }} />
          <Chat channel={channel} />
        </div>
      ) : (
        <Chat channel={channel} />
      )}
      {showMembers && server.ownerId && <button aria-label="Chiudi membri" onClick={() => toggle("showMembers")} className="fixed inset-0 z-10 bg-black/60 md:hidden" />}
      <AnimatePresence initial={false}>{showMembers && server.ownerId && <MemberList />}</AnimatePresence>
    </div>
  );
}

export function App() {
  const { signedIn, locked } = useSignedIn();
  const glow = useApp((s) => s.ambientGlow);
  const animations = useApp((s) => s.look.animations);
  return (
    <MotionConfig reducedMotion={animations ? "user" : "always"}>
      <div className="wallpaper" aria-hidden />
      {glow && <div className="ambient" aria-hidden />}
      <div className="relative flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <Titlebar />
        {signedIn === true && locked && <MfaScreen />}
        {signedIn === true && !locked && <Workspace />}
        {signedIn === false && <AuthScreen />}
      </div>
      {signedIn && <CommandPalette />}
      {signedIn && <CallBanner />}
      {signedIn && <WatchPlayer />}
    </MotionConfig>
  );
}
