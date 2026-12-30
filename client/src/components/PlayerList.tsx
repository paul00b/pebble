import type { Player } from "@shared";
import { Avatar, Button, cx } from "./primitives";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";

/** Everyone in the room in one row that scrolls: for screens too short for the
 *  camp fire. `onPick`: the host taps someone to remove them. */
export function PlayerList({ players, hostId, onPick, onInvite, className }: { players: Player[]; hostId: string; onPick?: (p: Player) => void; onInvite: () => void; className?: string }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  return (
    <ul className={cx("no-scrollbar -mx-3 shrink-0 items-center gap-1 overflow-x-auto px-3", className)}>
      {players.map((p) => {
        const canKick = onPick && p.id !== youId;
        const Tag = canKick ? "button" : "div";
        return (
          <li key={p.id} className="shrink-0">
            <Tag
              {...(canKick ? { type: "button" as const, onClick: () => onPick(p), "aria-label": t("lobby.kickName", { name: p.name }) } : {})}
              className={cx("flex min-h-11 items-center gap-2 px-1.5 text-left", canKick && "hover:bg-ink/10")}
            >
              <Avatar spirit={p.avatar} color={p.color} size={32} dim={!p.connected} />
              <span className="max-w-28 min-w-0">
                <span className="block truncate leading-none">{p.id === youId ? t("common.youCap") : p.name}</span>
                {(!p.connected || p.id === hostId) && <span className="block text-xs leading-none text-soft">{!p.connected ? t("lobby.away") : t("lobby.host")}</span>}
              </span>
            </Tag>
          </li>
        );
      })}
      <li className="shrink-0">
        <button type="button" onClick={onInvite} className="flex min-h-11 items-center gap-2 px-2 hover:bg-ink/10">
          <Icon name="plus" size={16.5} />
          {t("lobby.invite")}
        </button>
      </li>
    </ul>
  );
}

/** The host asks somebody to leave. */
export function KickSheet({ target, onClose }: { target: Player | null; onClose: () => void }) {
  const t = useT();
  const kick = useStore((s) => s.kick);
  return (
    <Sheet open={!!target} onClose={onClose} title={t("lobby.kickTitle", { name: target?.name ?? "" })}>
      <p className="mb-5 text-soft">{t("lobby.kickBody")}</p>
      <div className="flex gap-2">
        <Button full variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
        <Button
          full
          variant="danger"
          onClick={() => {
            if (target) kick(target.id);
            onClose();
          }}
        >
          {t("lobby.kick")}
        </Button>
      </div>
    </Sheet>
  );
}
