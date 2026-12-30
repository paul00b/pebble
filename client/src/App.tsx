import { lazy, Suspense, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Ambiance } from "@/components/Ambiance";
import { NoticeStack } from "@/components/NoticeStack";
import { Landing } from "@/screens/Landing";
import { Lobby } from "@/screens/Lobby";
import { JoinFlow, type Flow } from "@/screens/JoinFlow";
import { GameRune } from "@/pixel/react";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";

// The physics sandbox pulls in matter.js - load it only when actually opened.
const Sandbox = lazy(() => import("@/screens/Sandbox").then((m) => ({ default: m.Sandbox })));

/** Pull a room code out of a /r/CODE path, if present. */
function codeFromPath(): string {
  const m = window.location.pathname.match(/^\/r\/([a-z0-9]+)/i);
  return m ? m[1].toUpperCase() : "";
}

export default function App() {
  const room = useStore((s) => s.room);
  const [flow, setFlow] = useState<Flow | null>(null);
  const [sandbox, setSandbox] = useState(false);
  const [resuming, setResuming] = useState(() => !!codeFromPath());

  // Opening /r/CODE: a player who already has a seat gets it back at once
  // (refresh, phone woken up); a newcomer meets the join sheet.
  useEffect(() => {
    const code = codeFromPath();
    if (!code || useStore.getState().room) return setResuming(false);
    const { resumeRoom, pushNotice } = useStore.getState();
    resumeRoom(code).then((r) => {
      setResuming(false);
      if (r.ok) return;
      if (r.code === "error.noSeat") setFlow({ mode: "join", code });
      else pushNotice("warn", r.reason);
    });
  }, []);

  // Once we're in a room, close any open flow.
  useEffect(() => {
    if (room) setFlow(null);
  }, [room]);

  return (
    <MotionConfig reducedMotion="user">
      <Ambiance />
      <NoticeStack />

      {resuming && !room ? (
        <Resuming />
      ) : room ? (
        <Lobby room={room} onSandbox={() => setSandbox(true)} sandboxOpen={sandbox} />
      ) : (
        <Landing
          onCreate={(game) => setFlow({ mode: "create", game })}
          onJoin={(code) => setFlow({ mode: "join", code })}
          onSandbox={() => setSandbox(true)}
        />
      )}

      {/* Physics playground - overlays the home screen or the lobby. In a room
          it's shared (spawns/clears broadcast); otherwise a solo toy. */}
      {sandbox && (
        <Suspense fallback={null}>
          <Sandbox onBack={() => setSandbox(false)} shared={!!room} />
        </Suspense>
      )}

      <JoinFlow flow={flow} onClose={() => setFlow(null)} />
    </MotionConfig>
  );
}

function Resuming() {
  const t = useT();
  return (
    <div className="grid h-dvh place-items-center" role="status">
      <div className="flex flex-col items-center gap-4">
        <span style={{ animation: "breathe 1.2s steps(2) infinite" }}><GameRune game="sandbox" size={84} lit /></span>
        <p className="text-lg">{t("conn.resuming")}</p>
      </div>
    </div>
  );
}
