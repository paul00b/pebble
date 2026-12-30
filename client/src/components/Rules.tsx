import type { GameId } from "@shared";
import { rulesFor } from "@/rules";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { Button } from "./primitives";
import { Sheet } from "./Sheet";

/** The full how-to-play for a game: goal, steps, end, lookup tables, tip. */
export function RulesContent({ game, refs = true }: { game: GameId; refs?: boolean }) {
  const t = useT();
  const locale = useStore((s) => s.locale);
  const r = rulesFor(game, locale);
  if (!r) return null;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-lg leading-tight">{r.goal}</p>

      <ol className="flex flex-col gap-3.5">
        {r.steps.map((s) => (
          <li key={s.title} className="flex gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center bg-night text-xl leading-none" aria-hidden>
              {s.icon}
            </span>
            <div className="min-w-0">
              <h4 className="text-hot">{s.title}</h4>
              <p className="text-ink/85">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="bg-night px-4 py-3">
        <span className="text-hot">{t("rules.end")} </span>
        {r.end}
      </div>

      {refs &&
        r.refs?.map((ref) => (
          <section key={ref.title}>
            <h3 className="mb-1.5 text-xl">{ref.title}</h3>
            <ul className="divide-y divide-line">
              {ref.items.map((it) => (
                <li key={it.label} className="grid grid-cols-[2rem_1fr] gap-x-2 py-2 ">
                  <span className="text-xl leading-6" aria-hidden>{it.icon}</span>
                  <span>
                    <span className="text-hot">{it.label}</span>
                    <span className="block text-ink/85">{it.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}

      {r.tip && (
        <p className="text-ink/85">
          <span className="text-hot">{t("rules.tip")} </span>
          {r.tip}
        </p>
      )}
    </div>
  );
}

export function RulesSheet({ game, open, onClose }: { game: GameId; open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t(`game.${game}.name`)}
      footer={<Button full onClick={onClose}>{t("rules.gotIt")}</Button>}
    >
      <RulesContent game={game} />
    </Sheet>
  );
}
