import { useState, type ReactNode } from "react";
import { gameById, type GameId } from "@shared";
import { Button, IconButton, cx } from "@/components/primitives";
import { Sheet } from "@/components/Sheet";
import { RulesSheet } from "@/components/Rules";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SoundToggle } from "@/components/SoundToggle";
import { rulesFor } from "@/rules";
import { useStore } from "@/lib/store";
import { useTable } from "@/lib/theme";
import { useT } from "@/lib/useT";

const SEEN_KEY = "pebble.rulesSeen";
const seenGames = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
  } catch {
    return [];
  }
};
const markSeen = (id: string) => {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...seenGames(), id])]));
  } catch {
    /* private mode: the reminder just shows again */
  }
};

/** Shared chrome for any in-game screen. The page itself never scrolls: a thin
 *  header, then a stage that fills the rest of the screen. */
export function GameShell({
  game,
  onLeave,
  isHost = false,
  onEndGame,
  over = false,
  children,
}: {
  game: GameId;
  onLeave: () => void;
  isHost?: boolean;
  /** Ends the game and brings everyone back to the lobby (host only). */
  onEndGame?: () => void;
  /** The game is finished: no more need for the goal reminder. */
  over?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  useTable(game);
  const locale = useStore((s) => s.locale);
  const [sheet, setSheet] = useState<null | "rules" | "menu" | "end" | "leave">(null);
  const [coach, setCoach] = useState(() => !seenGames().includes(game));
  const goal = rulesFor(game, locale)?.goal;

  const dismissCoach = () => {
    setCoach(false);
    markSeen(game);
  };
  const openRules = () => {
    setSheet("rules");
    dismissCoach();
  };

  return (
    <div data-app-frame className="flex h-[var(--app-h,100dvh)] flex-col overflow-hidden pt-[env(safe-area-inset-top)]">
      <ConnectionBadge />
      <header className="mx-auto flex h-13 w-full max-w-6xl shrink-0 items-center justify-between gap-2 pl-4 pr-1.5 short:h-11">
        <h1 className="flex min-w-0 items-center gap-2 font-display text-xl leading-none">
          <span aria-hidden>{gameById(game).emoji}</span>
          <span className={cx("truncate", t(`game.${game}.name`).length > 12 && "max-sm:text-base")}>{t(`game.${game}.name`)}</span>
        </h1>
        <div className="flex items-center">
          <Button variant="secondary" size="sm" icon="help" onClick={openRules} className="mr-1">
            {t("rules.open")}
          </Button>
          <SoundToggle className="max-xs:hidden" />
          <IconButton icon="more" label={t("common.menu")} onClick={() => setSheet("menu")} />
        </div>
      </header>

      {/* First time with this game on this device: the goal, without blocking. */}
      {coach && goal && !over && (
        <div className="mx-auto w-full max-w-6xl shrink-0 px-3 pb-2 short:hidden [@media(max-height:650px)]:hidden">
          <div className="flex items-center gap-2 rounded-control bg-paper py-1.5 pl-3.5 pr-1">
            <p className="min-w-0 flex-1 text-sm leading-snug">{goal}</p>
            {/* On a phone the Rules button sits right above; the goal gets the width. */}
            <Button variant="quiet" size="sm" onClick={openRules} className="shrink-0 underline underline-offset-4 max-sm:hidden">
              {t("rules.how")}
            </Button>
            <IconButton icon="close" label={t("common.close")} onClick={dismissCoach} className="h-10 w-10" />
          </div>
        </div>
      )}

      <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
        <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
          {children}
        </div>
      </main>

      <RulesSheet game={game} open={sheet === "rules"} onClose={() => setSheet(null)} />

      <Sheet open={sheet === "menu"} onClose={() => setSheet(null)} title={t("common.menu")}>
        <div className="mb-3 flex items-center justify-between">
          <span>{t("common.soundAndLanguage")}</span>
          <span className="flex">
            <SoundToggle />
            <LanguageToggle />
          </span>
        </div>
        <div className="flex flex-col gap-2">
          {isHost && onEndGame && (
            <Button variant="secondary" full icon="flag" onClick={() => setSheet("end")}>
              {t("game.endGame")}
            </Button>
          )}
          <Button variant="secondary" full icon="leave" onClick={() => setSheet("leave")}>
            {t("common.leaveRoom")}
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={sheet === "end" || sheet === "leave"}
        onClose={() => setSheet(null)}
        title={sheet === "leave" ? t("game.leaveTitle") : t("game.endTitle")}
      >
        <p className="mb-5 text-soft">{sheet === "leave" ? t("game.leaveBody") : t("game.endBody")}</p>
        <div className="flex gap-2">
          <Button variant="secondary" full onClick={() => setSheet(null)}>
            {t("common.keepPlaying")}
          </Button>
          <Button
            variant="danger"
            full
            onClick={() => {
              const leaving = sheet === "leave";
              setSheet(null);
              leaving ? onLeave() : onEndGame?.();
            }}
          >
            {sheet === "leave" ? t("common.leave") : t("game.endConfirm")}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
