import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Segmented, Stepper, TextField, Toggle, cx } from "@/components/primitives";
import { Icon } from "@/components/Icon";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import {
  BOMB_BOUNDS,
  BOMB_DIFFICULTIES,
  CN_WORDS,
  D9_BOUNDS,
  GA_BOUNDS,
  PB_BOUNDS,
  PB_CATEGORIES,
  PB_DEFAULT_CATEGORIES,
  PB_SUGGESTED_CATEGORIES,
  SF_BOUNDS,
  SIX_TARGETS,
  SKYJO_TARGETS,
  UNO_BOUNDS,
  type GameId,
  type Language,
  type RoomState,
} from "@shared";

/** Games whose words depend on the room's language. */
const WORD_GAMES: GameId[] = ["bombparty", "petitbac", "codenames", "gartic", "devine9", "spyfall"];
const TUNABLE: GameId[] = [...WORD_GAMES, "uno", "sixquiprend", "skyjo"];
export const hasSettings = (id: GameId) => TUNABLE.includes(id);

const clock = (v: number) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;

/** Options for the picked game. The host edits, everyone else reads. */
export function GameSettings({ room, isHost }: { room: RoomState; isHost: boolean }) {
  const t = useT();
  const updateSettings = useStore((s) => s.updateSettings);
  const setGameLanguage = useStore((s) => s.setGameLanguage);
  const g = room.selectedGame;
  const set = (patch: Record<string, unknown>) => updateSettings(g, patch);
  const lock = !isHost;
  const sec = (v: number) => t("set.seconds", { n: v });
  const s = room.settings;

  return (
    <div className="flex flex-col gap-3">
      {lock && <p className="text-soft">{t("lobby.rulesReadonly")}</p>}

      {WORD_GAMES.includes(g) && (
        <Row label={t("lobby.gameLanguage")}>
          <Segmented
            label={t("lobby.gameLanguage")}
            value={room.gameLanguage}
            disabled={lock}
            onChange={(l: Language) => setGameLanguage(l)}
            options={[
              { value: "fr", label: "Français" },
              { value: "en", label: "English" },
            ]}
          />
        </Row>
      )}

      {g === "bombparty" && (
        <>
          <Row label={t("set.bombparty.difficulty")}>
            <Segmented
              label={t("set.bombparty.difficulty")}
              value={s.bombparty.minWordsPerPrompt}
              disabled={lock}
              onChange={(v) => set({ minWordsPerPrompt: v })}
              options={BOMB_DIFFICULTIES.map((d) => ({ value: d.minWords as number, label: t(`set.bombparty.diff.${d.key}`) }))}
            />
          </Row>
          <Stepper label={t("set.bombparty.minTurn")} hint={t("set.bombparty.minTurnHint")} value={s.bombparty.minTurnSec} format={sec} {...BOMB_BOUNDS.minTurnSec} disabled={lock} onChange={(v) => set({ minTurnSec: v })} />
          <Stepper label={t("set.bombparty.syllableAge")} hint={t("set.bombparty.syllableAgeHint")} value={s.bombparty.syllableMaxAge} {...BOMB_BOUNDS.syllableMaxAge} disabled={lock} onChange={(v) => set({ syllableMaxAge: v })} />
          <Stepper label={t("set.bombparty.startLives")} value={s.bombparty.startLives} {...BOMB_BOUNDS.startLives} disabled={lock} onChange={(v) => set({ startLives: v })} />
          <Stepper label={t("set.bombparty.maxLives")} value={s.bombparty.maxLives} min={s.bombparty.startLives} max={BOMB_BOUNDS.maxLives.max} disabled={lock} onChange={(v) => set({ maxLives: v })} />
          <Stepper label={t("set.bombparty.maxPlayers")} value={s.bombparty.maxPlayers} {...BOMB_BOUNDS.maxPlayers} disabled={lock} onChange={(v) => set({ maxPlayers: v })} />
        </>
      )}

      {g === "petitbac" && (
        <>
          <Stepper label={t("set.pb.rounds")} value={s.petitbac.rounds} {...PB_BOUNDS.rounds} disabled={lock} onChange={(v) => set({ rounds: v })} />
          <Stepper label={t("set.pb.minWrite")} hint={t("set.pb.minWriteHint")} value={s.petitbac.minWriteSec} step={5} format={sec} {...PB_BOUNDS.minWriteSec} disabled={lock} onChange={(v) => set({ minWriteSec: v })} />
          <Categories chosen={s.petitbac.categories} language={room.gameLanguage} lock={lock} onChange={(categories) => set({ categories })} />
        </>
      )}

      {g === "gartic" && (
        <Stepper label={t("set.ga.laps")} hint={t("set.ga.lapsHint", { n: room.players.length, min: Math.max(1, Math.round((room.players.length * s.gartic.laps * 75) / 60)) })} value={s.gartic.laps} {...GA_BOUNDS.laps} disabled={lock} onChange={(v) => set({ laps: v })} />
      )}

      {g === "devine9" && (
        <>
          <Stepper label={t("set.d9.turnSec")} value={s.devine9.turnSec} step={5} format={sec} {...D9_BOUNDS.turnSec} disabled={lock} onChange={(v) => set({ turnSec: v })} />
          <Stepper label={t("set.d9.roundsPerTeam")} value={s.devine9.roundsPerTeam} {...D9_BOUNDS.roundsPerTeam} disabled={lock} onChange={(v) => set({ roundsPerTeam: v })} />
        </>
      )}

      {g === "spyfall" && (
        <Stepper label={t("set.sf.roundSec")} value={s.spyfall.roundSec} step={30} format={clock} {...SF_BOUNDS.roundSec} disabled={lock} onChange={(v) => set({ roundSec: v })} />
      )}

      {g === "codenames" && <CustomWords words={s.codenames.customWords} lock={lock} onChange={(customWords) => set({ customWords })} />}

      {(g === "sixquiprend" || g === "skyjo") && (
        <Row label={t("set.target.label")}>
          <Segmented
            label={t("set.target.label")}
            value={s[g].scoreTarget}
            disabled={lock}
            onChange={(v: number) => set({ scoreTarget: v })}
            options={(g === "skyjo" ? SKYJO_TARGETS : SIX_TARGETS).map((n) => ({
              value: n as number,
              label: n === 0 ? t("set.target.single") : t(g === "skyjo" ? "set.target.points" : "set.target.heads", { n }),
            }))}
          />
          <p className="mt-1.5 text-sm leading-snug text-soft">
            {t(s[g].scoreTarget === 0 ? "set.target.singleHint" : "set.target.hint", { n: s[g].scoreTarget })}
          </p>
        </Row>
      )}

      {g === "uno" && (
        <>
          <Stepper label={t("set.uno.scoreTarget")} value={s.uno.scoreTarget} step={100} format={(v) => (v === 0 ? t("set.uno.singleRound") : t("set.uno.points", { n: v }))} {...UNO_BOUNDS.scoreTarget} disabled={lock} onChange={(v) => set({ scoreTarget: v })} />
          <Stepper label={t("set.uno.startingHand")} value={s.uno.startingHand} {...UNO_BOUNDS.startingHand} disabled={lock} onChange={(v) => set({ startingHand: v })} />
          <Toggle label={t("set.uno.stacking")} hint={t("set.uno.stackingHint")} value={s.uno.stacking} disabled={lock} onChange={(v) => set({ stacking: v })} />
          <Toggle label={t("set.uno.drawToMatch")} hint={t("set.uno.drawToMatchHint")} value={s.uno.drawToMatch} disabled={lock} onChange={(v) => set({ drawToMatch: v })} />
          <Toggle label={t("set.uno.forcePlay")} hint={t("set.uno.forcePlayHint")} value={s.uno.forcePlay} disabled={lock} onChange={(v) => set({ forcePlay: v })} />
          <Stepper label={t("set.uno.unoPenalty")} hint={t("set.uno.unoPenaltyHint")} value={s.uno.unoPenalty} {...UNO_BOUNDS.unoPenalty} disabled={lock} onChange={(v) => set({ unoPenalty: v })} />
        </>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5">{label}</div>
      {children}
    </div>
  );
}

const key = (x: string) => x.trim().toLowerCase();

function Categories({
  chosen,
  language,
  lock,
  onChange,
}: {
  chosen: string[];
  language: Language;
  lock: boolean;
  onChange: (c: string[]) => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState("");
  // No custom list yet = the language's defaults, all ticked.
  const selected = chosen.length ? chosen : PB_DEFAULT_CATEGORIES[language];
  const on = useMemo(() => new Set(selected.map(key)), [selected]);
  const pool = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const c of [...PB_DEFAULT_CATEGORIES[language], ...selected, ...(lock ? [] : PB_SUGGESTED_CATEGORIES[language])])
      if (!seen.has(key(c))) {
        seen.add(key(c));
        out.push(c);
      }
    return lock ? out.filter((c) => on.has(key(c))) : out;
  }, [language, selected, lock, on]);
  const atMin = selected.length <= PB_CATEGORIES.min;
  const atMax = selected.length >= PB_CATEGORIES.max;

  const add = () => {
    const clean = draft.trim().replace(/\s+/g, " ").slice(0, PB_CATEGORIES.maxLen);
    if (clean && !atMax && !on.has(key(clean))) onChange([...selected, clean]);
    setDraft("");
  };

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span>{t("set.pb.categories")}</span>
        <span className="text-sm text-soft">{t("set.pb.count", { n: selected.length, min: PB_CATEGORIES.min })}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {pool.map((c) => {
          const active = on.has(key(c));
          return (
            <button
              key={c}
              type="button"
              aria-pressed={active}
              disabled={lock || (active ? atMin : atMax)}
              onClick={() => onChange(active ? selected.filter((x) => key(x) !== key(c)) : [...selected, c])}
              className={cx(
                "inline-flex min-h-10 items-center gap-1 rounded-full px-3.5 text-sm font-medium transition disabled:cursor-default",
                active ? "bg-ink text-paper" : "text-ink ring-1 ring-inset ring-line enabled:hover:ring-ink disabled:opacity-50"
              )}
            >
              {active && !lock && <Icon name="check" size={14} />}
              {c}
            </button>
          );
        })}
      </div>
      {!lock && (
        <div className="mt-3 flex gap-2">
          <TextField
            value={draft}
            maxLength={PB_CATEGORIES.maxLen}
            disabled={atMax}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
            placeholder={t("set.pb.addPlaceholder")}
            aria-label={t("set.pb.addPlaceholder")}
            enterKeyHint="done"
          />
          <Button variant="secondary" onClick={add} disabled={atMax || !draft.trim()}>{t("set.pb.add")}</Button>
        </div>
      )}
    </div>
  );
}

function CustomWords({ words, lock, onChange }: { words: string[]; lock: boolean; onChange: (w: string[]) => void }) {
  const t = useT();
  const [text, setText] = useState(words.join("\n"));
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const parse = (raw: string) => raw.split(/[\n,;]/).map((w) => w.trim()).filter(Boolean);

  if (lock)
    return (
      <p>{words.length >= CN_WORDS.minToUse ? t("set.cn.usingCustom", { n: words.length }) : t("set.cn.usingBank")}</p>
    );

  const n = parse(text).length;
  return (
    <label className="block">
      <span className="mb-1.5 block">{t("set.cn.custom")}</span>
      <textarea
        value={text}
        rows={5}
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => onChange(parse(v)), 400);
        }}
        placeholder={t("set.cn.placeholder")}
        className="w-full resize-y rounded-control border-2 border-line bg-paper px-4 py-3 outline-none placeholder:text-ink/55 focus:border-ink"
      />
      <span className="mt-1 block text-sm text-soft">
        {n === 0
          ? t("set.cn.usingBank")
          : n >= CN_WORDS.minToUse
            ? t("set.cn.ready", { n })
            : t("set.cn.need", { n, min: CN_WORDS.minToUse })}
      </span>
    </label>
  );
}
