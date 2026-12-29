import { useState } from "react";
import type { Player } from "@shared";
import { Avatar, Button, cx } from "./primitives";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";

/** Everyone in the room as pebbles. A row that scrolls on phones, a list on
 *  desktop. The host taps someone to remove them. */
export function PlayerList({
  players,
  hostId,
  isHost,
  onInvite,
}: {
  players: Player[];
  hostId: string;
  isHost: boolean;
  onInvite: () => void;
}) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const kick = useStore((s) => s.kick);
  const [target, setTarget] = useState<Player | null>(null);

  return (
    <>
      <ul className="no-scrollbar -mx-3 flex gap-1 overflow-x-auto px-3 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0">
        {players.map((p) => {
          const canKick = isHost && p.id !== youId;
          const Tag = canKick ? "button" : "div";
          return (
            <li key={p.id} className="shrink-0">
              <Tag
                {...(canKick ? { type: "button" as const, onClick: () => setTarget(p), "aria-label": t("lobby.kickName", { name: p.name }) } : {})}
                className={cx(
                  "flex w-[4.6rem] flex-col items-center gap-1 rounded-control px-1 py-1.5 text-center lg:w-full lg:flex-row lg:gap-3 lg:px-2 lg:text-left",
                  canKick && "transition hover:bg-ink/8"
                )}
              >
                <Avatar emoji={p.avatar} color={p.color} size={42} dim={!p.connected} />
                <span className="w-full min-w-0">
                  <span className="block truncate text-sm font-semibold leading-tight lg:text-base">
                    {p.id === youId ? t("common.youCap") : p.name}
                  </span>
                  <span className="block truncate text-xs leading-tight text-soft lg:text-sm">
                    {!p.connected ? t("lobby.away") : p.id === hostId ? t("lobby.host") : "\u00a0"}
                  </span>
                </span>
              </Tag>
            </li>
          );
        })}
        <li className="shrink-0 lg:mt-1">
          <button
            type="button"
            onClick={onInvite}
            className="flex w-[4.6rem] flex-col items-center gap-1 rounded-control px-1 py-1.5 transition hover:bg-ink/8 lg:w-full lg:flex-row lg:gap-3 lg:px-2"
          >
            <span className="pebble-b grid h-[42px] w-[42px] shrink-0 place-items-center border-2 border-dashed border-ink/50">
              <Icon name="plus" />
            </span>
            <span className="text-sm font-semibold leading-tight lg:text-base">{t("lobby.invite")}</span>
          </button>
        </li>
      </ul>

      <Sheet open={!!target} onClose={() => setTarget(null)} title={t("lobby.kickTitle", { name: target?.name ?? "" })}>
        <p className="mb-5 text-soft">{t("lobby.kickBody")}</p>
        <div className="flex gap-2">
          <Button full variant="secondary" onClick={() => setTarget(null)}>{t("common.cancel")}</Button>
          <Button
            full
            variant="danger"
            onClick={() => {
              if (target) kick(target.id);
              setTarget(null);
            }}
          >
            {t("lobby.kick")}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
