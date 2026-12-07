import { AnimatePresence, MotionConfig } from "framer-motion";
import { Chat } from "./components/Chat";
import { CommandPalette } from "./components/CommandPalette";
import { MemberList } from "./components/MemberList";
import { ServerRail } from "./components/ServerRail";
import { Sidebar } from "./components/Sidebar";
import { Titlebar } from "./components/Titlebar";
import { VoicePanel } from "./components/VoicePanel";
import { useApp, useCurrent } from "./stores/app";

export function App() {
  const { channel } = useCurrent();
  const glow = useApp((s) => s.ambientGlow);
  const showMembers = useApp((s) => s.showMembers);
  return (
    <MotionConfig reducedMotion="user">
      {glow && <div className="ambient" aria-hidden />}
      <div className="relative flex h-full flex-col">
        <Titlebar />
        <div className="flex min-h-0 flex-1">
          <ServerRail />
          <Sidebar />
          {channel.kind === "voice" ? <VoicePanel key={channel.id} /> : <Chat />}
          <AnimatePresence initial={false}>
            {showMembers && channel.kind !== "dm" && <MemberList />}
          </AnimatePresence>
        </div>
      </div>
      <CommandPalette />
    </MotionConfig>
  );
}
