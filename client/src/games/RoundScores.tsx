// Between two rounds of a game where the lowest total wins (6 Qui Prend, Skyjo):
// what everyone just scored, the running total, and what comes next.

import type { ReactNode } from "react";
import type { Player, RoomState } from "@shared";
import { Avatar } from "@/components/primitives";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { HostAction, StatusBar } from "./kit";

export interface RoundRow {
  player: Player;
  round: number;
  total: number;
  detail?: ReactNode;
}

export function RoundScores({
  room,
  title,
  target,
  rows,
  timer,
}: {
  room: RoomState;
  title: string;
  /** What ends the game, in one sentence. */
  target: string;
  rows: RoundRow[];
  timer?: { start: number; deadline: number };
}) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const gameAction = useStore((s) => s.gameAction);
  const isHost = room.hostId === youId;
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

  return (
    <>
      <StatusBar mine={isHost} timer={timer}>{t("round.soon")}</StatusBar>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-3 py-2">
        <div className="text-center">
          <h2 className="font-display text-3xl leading-tight">{title}</h2>
          <p className="leading-snug">{target}</p>
        </div>
        <table className="w-full border-separate border-spacing-0 rounded-panel bg-paper px-4 py-1.5">
          <thead>
            <tr className="text-sm">
              <th className="py-1 text-left font-medium">{t("round.player")}</th>
              <th className="w-16 py-1 text-right font-medium">{t("round.round")}</th>
              <th className="w-16 py-1 text-right font-medium">{t("round.total")}</th>
            </tr>
          </thead>
          <tbody>
            {[...rows]
              .sort((a, b) => a.total - b.total)
              .map(({ player: p, round, total, detail }) => (
                <tr key={p.id} className="tabular-nums [&>td]:border-t [&>td]:border-line [&>td]:py-1">
                  <td>
                    <span className="flex min-h-8 items-center gap-2.5">
                      <Avatar spirit={p.avatar} color={p.color} size={28} />
                      <span className="min-w-0">
                        <span className="block max-w-[10rem] truncate font-semibold leading-tight">
                          {p.id === youId ? t("common.youCap") : p.name}
                        </span>
                        {detail && <span className="block text-sm leading-tight text-soft">{detail}</span>}
                      </span>
                    </span>
                  </td>
                  <td className="text-right">{signed(round)}</td>
                  <td className="text-right text-lg font-bold">{total}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <div className="sticky bottom-0 bg-table pb-1 pt-1">
          <HostAction room={room} label={t("round.next")} onClick={() => gameAction({ type: "next" })} />
        </div>
      </div>
    </>
  );
}
