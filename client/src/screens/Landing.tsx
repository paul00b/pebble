import { useState } from "react";
import { motion } from "framer-motion";
import { Button, TextField, cx } from "@/components/primitives";
import { Wordmark } from "@/components/Wordmark";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SoundToggle } from "@/components/SoundToggle";
import { TABLE, useTable } from "@/lib/theme";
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
  useTable("home");
  const [code, setCode] = useState("");
  const ready = code.trim().length >= 3;

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] sm:px-8">
      <ConnectionBadge />
      <header className="-mr-2 flex h-16 items-center justify-between">
        <Wordmark />
        <div className="flex items-center">
          <SoundToggle />
          <LanguageToggle />
        </div>
      </header>

      <main className="flex flex-1 flex-col justify-center gap-10 py-4 lg:grid lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-14">
        <div>
          <h1 className="font-display text-[clamp(2.9rem,13vw,5.4rem)] leading-[0.98] -ml-0.5 lg:text-[clamp(4rem,6.6vw,6.2rem)]">
            {t("landing.title1")} {t("landing.title2")}
          </h1>
          <p className="mt-6 max-w-md text-lg leading-snug">{t("landing.subtitle")}</p>

          <div className="mt-7 flex max-w-md flex-col gap-3">
            <Button size="lg" full onClick={() => onCreate()}>
              {t("landing.create")}
            </Button>
            <form
              className="flex gap-2"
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
                className={cx("min-h-14 flex-1 border-transparent", code && "font-bold tracking-[0.2em]")}
              />
              <Button type="submit" size="lg" variant="secondary" disabled={!ready} className="px-5">
                {t("join.joinBtn")}
              </Button>
            </form>
          </div>
        </div>

        {/* The shelf: every game is a painted pebble. Tap one to open a room with it. */}
        <section aria-label={t("landing.nowPlaying")}>
          <ul className="grid grid-cols-3 gap-x-2 gap-y-5 min-[30rem]:grid-cols-4 md:grid-cols-5 lg:grid-cols-4">
            {GAMES.map((g, i) => (
              <li key={g.id}>
                <GamePebble
                  color={TABLE[g.id]}
                  cut={i % 3}
                  order={i}
                  emoji={g.emoji}
                  name={t(`game.${g.id}.name`)}
                  meta={t("game.players", { min: g.minPlayers, max: g.maxPlayers })}
                  onClick={() => onCreate(g.id)}
                />
              </li>
            ))}
            <li>
              <GamePebble
                color="#ffffff"
                cut={1}
                order={GAMES.length}
                emoji="🧩"
                name={t("landing.sandbox")}
                meta={t("landing.sandboxTag")}
                onClick={onSandbox}
              />
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}

function GamePebble({
  color,
  cut,
  order,
  emoji,
  name,
  meta,
  onClick,
}: {
  color: string;
  cut: number;
  order: number;
  emoji: string;
  name: string;
  meta: string;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.95 }}
      className="group flex w-full flex-col items-center gap-2 rounded-panel text-center"
    >
      {/* One entrance: the pebbles are dropped on the table, one after another. */}
      <motion.span
        initial={{ y: -36, opacity: 0, rotate: cut * 8 - 8 }}
        animate={{ y: 0, opacity: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 20, delay: order * 0.035 }}
        className={cx(
          "sandbox-solid grid aspect-[1.12] w-[82%] max-w-32 place-items-center text-[clamp(2.2rem,9vw,3.4rem)] leading-none ring-4 ring-paper",
          ["pebble-a", "pebble-b", "pebble-c"][cut]
        )}
        style={{ background: color }}
      >
        <span className="transition-transform duration-200 group-hover:scale-115" aria-hidden>{emoji}</span>
      </motion.span>
      <span>
        <span className="block text-balance font-semibold leading-tight">{name}</span>
        <span className="block text-sm leading-tight text-soft">{meta}</span>
      </span>
    </motion.button>
  );
}
