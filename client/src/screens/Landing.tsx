import { useState } from "react";
import { Button, IconButton, TextField, cx } from "@/components/primitives";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { Settings } from "@/components/Settings";
import { Sheet } from "@/components/Sheet";
import { SoundToggle } from "@/components/SoundToggle";
import { GameRune, PixelStage } from "@/pixel/react";
import { TitleScene } from "@/pixel/scenes/title";
import { playSound } from "@/lib/sound";
import { useT } from "@/lib/useT";
import { GAMES, type GameId } from "@shared";

export function Landing({
  onCreate,
  onJoin,
  onSandbox,
}: {
  /** With a game: the room opens with it already picked. */
  onCreate: (game?: GameId) => void;
  onJoin: (code: string) => void;
  onSandbox: () => void;
}) {
  const t = useT();
  const [code, setCode] = useState("");
  const [prefs, setPrefs] = useState(false);
  const ready = code.trim().length >= 3;

  return (
    <div className="flex min-h-dvh flex-col pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="relative">
        {/* PEBBLE falls from the sky by the fire: the scene is the title. */}
        <h1 className="sr-only">Pebble</h1>
        <PixelStage make={(cv) => new TitleScene(cv)} className="h-[clamp(15rem,52svh,38rem)] w-full bg-night" />
        <header className="absolute right-2 top-[max(0.5rem,env(safe-area-inset-top))] flex bg-night/70">
          <SoundToggle />
          <IconButton icon="settings" label={t("common.settings")} onClick={() => setPrefs(true)} />
        </header>
      </div>
      <ConnectionBadge />

      <main className="mx-auto w-full max-w-5xl px-4 sm:px-8">
        <p className="mt-5 text-balance text-center text-xl sm:text-2xl">{t("landing.subtitle")}</p>
        <div className="mx-auto mt-4 grid max-w-md gap-3 md:max-w-none md:grid-cols-2 md:gap-6">
          <Button size="lg" full onClick={() => onCreate()}>
            {t("landing.create")}
          </Button>
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (ready) onJoin(code.trim());
            }}
          >
            <TextField
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
              placeholder={t("landing.codePh")}
              aria-label={t("join.code")}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              className={cx("min-h-14 flex-1", code && "text-2xl tracking-[0.15em]")}
            />
            <Button type="submit" size="lg" variant="secondary" disabled={!ready} className="px-4">
              {t("join.joinBtn")}
            </Button>
          </form>
        </div>

        {/* Every game is a carved pebble. Tap one to open a room with it. */}
        <section aria-label={t("lobby.chooseGame")} className="mt-9">
          <ul className="grid grid-cols-3 gap-x-1 gap-y-5 min-[30rem]:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
            {GAMES.map((g) => (
              <li key={g.id}>
                <GamePebble game={g.id} name={t(`game.${g.id}.name`)} meta={t("game.players", { min: g.minPlayers, max: g.maxPlayers })} onClick={() => onCreate(g.id)} />
              </li>
            ))}
            <li>
              <GamePebble game="sandbox" name={t("landing.sandbox")} meta={t("landing.sandboxTag")} onClick={onSandbox} />
            </li>
          </ul>
        </section>
      </main>

      <Sheet open={prefs} onClose={() => setPrefs(false)} title={t("common.settings")}>
        <Settings />
      </Sheet>
    </div>
  );
}

function GamePebble({ game, name, meta, onClick }: { game: GameId | "sandbox"; name: string; meta: string; onClick: () => void }) {
  const [hot, setHot] = useState(false);
  const on = () => {
    if (!hot) playSound("type", { n: game.length });
    setHot(true);
  };
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerEnter={(e) => e.pointerType === "mouse" && on()}
      onPointerLeave={() => setHot(false)}
      onPointerDown={() => setHot(true)}
      onFocus={() => setHot(true)}
      onBlur={() => setHot(false)}
      className="flex w-full flex-col items-center gap-1.5 text-center"
    >
      <span className={cx("transition-transform duration-150 [transition-timing-function:steps(3)]", hot && "-translate-y-1.5")}>
        <GameRune game={game} size={84} lit={hot} />
      </span>
      <span>
        <span className={cx("block text-balance text-lg leading-none", hot && "text-hot")}>{name}</span>
        <span className="mt-1 block text-sm leading-tight text-soft">{meta}</span>
      </span>
    </button>
  );
}
