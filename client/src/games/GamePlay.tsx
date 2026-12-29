import { lazy, Suspense, type ComponentType } from "react";
import { GameShell } from "./GameShell";
import { selectSpectating, useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import type { GameId, RoomState } from "@shared";

type View = ComponentType<{ room: RoomState }>;
const load = <K extends string>(imp: () => Promise<Record<K, View>>, name: K) =>
  lazy(() => imp().then((m) => ({ default: m[name] })));

// Each game's code is fetched the first time it's played.
const VIEWS: Record<GameId, View> = {
  bombparty: load(() => import("./BombParty"), "BombParty"),
  petitbac: load(() => import("./PetitBac"), "PetitBac"),
  sixquiprend: load(() => import("./SixQuiPrend"), "SixQuiPrend"),
  codenames: load(() => import("./Codenames"), "Codenames"),
  skyjo: load(() => import("./Skyjo"), "Skyjo"),
  gartic: load(() => import("./Gartic"), "Gartic"),
  devine9: load(() => import("./Devine9"), "Devine9"),
  spyfall: load(() => import("./Spyfall"), "Spyfall"),
  complots: load(() => import("./Complots"), "Complots"),
  chateau: load(() => import("./Chateau"), "Chateau"),
  loveletter: load(() => import("./LoveLetter"), "LoveLetter"),
  uno: load(() => import("./Uno"), "Uno"),
  exploding: load(() => import("./Exploding"), "Exploding"),
};

/** Renders the active game for a room whose phase is "playing". */
export function GamePlay({ room, onLeave }: { room: RoomState; onLeave: () => void }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const toLobby = useStore((s) => s.toLobby);
  const spectating = useStore(selectSpectating);
  const Game = room.game ? VIEWS[room.game.kind] : null;
  const over = !!room.game && ("over" in room.game ? room.game.over : room.game.phase === "over");
  const loading = <div className="grid flex-1 place-items-center">{t("common.oneSec")}</div>;

  return (
    <GameShell key={room.selectedGame} game={room.selectedGame} onLeave={onLeave} isHost={room.hostId === youId} onEndGame={toLobby} over={over}>
      {spectating && (
        <p role="status" className="mb-2 shrink-0 rounded-control bg-paper px-4 py-2.5 text-center font-medium leading-tight">
          {t("game.spectating")}
        </p>
      )}
      {/* `inert`: someone who joined mid-game watches, their taps do nothing. */}
      <div className="flex flex-1 flex-col" {...(spectating ? { inert: "" } : {})}>
        <Suspense fallback={loading}>{Game ? <Game room={room} /> : loading}</Suspense>
      </div>
    </GameShell>
  );
}
