import { useEffect, useRef } from "react";
import type { Player } from "@shared";
import { useSize } from "@/games/kit";
import { PixelStage } from "@/pixel/react";
import { tintIndex } from "@/pixel/palette";
import { CampScene, seats } from "@/pixel/scenes/camp";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { Icon } from "./Icon";
import { cx } from "./primitives";

/** Everybody around the fire: the lobby, and the end of each game. The scene is
 *  the picture, the names are real text (and buttons, when you can do something). */
export function Camp({ players, winners, hostId, onPick, className }: { players: Player[]; winners?: string[]; hostId?: string; onPick?: (p: Player) => void; className?: string }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const { ref, width, height } = useSize<HTMLDivElement>();
  const scene = useRef<CampScene | null>(null);
  const sync = () =>
    scene.current?.sync(players.map((p) => ({ id: p.id, spirit: p.avatar, tint: tintIndex(p.color), away: !p.connected })), winners);
  const key = players.map((p) => `${p.id}${p.avatar}${p.color}${p.connected}`).join() + winners?.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(sync, [key]);
  const at = width ? seats(players.length, width, height) : [];

  return (
    <div ref={ref} className={cx("relative overflow-hidden bg-night", className)}>
      <PixelStage
        className="absolute inset-0"
        make={(cv) => new CampScene(cv)}
        onScene={(s) => {
          scene.current = s;
          sync();
        }}
      />
      <ul className="pointer-events-none absolute inset-0">
        {at.map((s, i) => {
          const p = players[i], pick = onPick && p.id !== youId, name = p.id === youId ? t("common.youCap") : p.name;
          const Tag = pick ? "button" : "span";
          return (
            <li key={p.id} className="absolute flex justify-center" style={{ left: `${s.x * 100}%`, top: `calc(${s.y * 100}% + 5px)`, width: s.w, marginLeft: -s.w / 2 }}>
              <Tag
                {...(pick ? { type: "button" as const, onClick: () => onPick(p), "aria-label": t("lobby.kickName", { name: p.name }) } : {})}
                className={cx(
                  "max-w-full bg-night/85 px-1.5 text-sm leading-[1.15rem]",
                  winners?.includes(p.id) ? "text-hot" : !p.connected ? "text-soft" : "text-ink",
                  pick && "pointer-events-auto relative before:absolute before:-inset-x-1 before:-bottom-1 before:-top-9 hover:bg-hot hover:text-night"
                )}
              >
                <span className="block truncate">
                  {p.connected ? name : `${name}, ${t("lobby.away").toLowerCase()}`}
                  {p.id === hostId && p.connected && <Icon name="crown" size={14} className="-mt-1 ml-1.5 inline text-hot" />}
                </span>
              </Tag>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
