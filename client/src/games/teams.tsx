// What the two-team games share (Codenames, Devine 9): how a team looks and is
// named, and text that fits its tile. A team is never only a colour: it always
// comes with its shape (diamond / circle) and, where there's room, its name.

import { useEffect, useMemo, useState } from "react";
import { cx } from "@/components/primitives";
import { useT } from "@/lib/useT";
import { useSize } from "./kit";

export type Team = "red" | "blue";
export const TEAMS: Team[] = ["red", "blue"];
export const otherTeam = (t: Team): Team => (t === "red" ? "blue" : "red");
export const TEAM_BG: Record<Team, string> = { red: "bg-team-red text-night", blue: "bg-team-blue text-night" };
/** A whole camp: a dark panel in a frame of its colour. */
export const TEAM_PANEL: Record<Team, string> = { red: "border-4 border-team-red bg-night/60", blue: "border-4 border-team-blue bg-night/60" };
export const TEAM_LIGHT: Record<Team, string> = { red: "--hue-red", blue: "--hue-blue" };
export const TEAM_TEXT: Record<Team, string> = { red: "text-team-red", blue: "text-team-blue" };

/** The team's words, declined for use inside a sentence. */
export function useTeamWords() {
  const t = useT();
  return (team: Team) => ({
    name: t(`team.${team}.name`),
    les: t(`team.${team}.les`),
    Les: t(`team.${team}.Les`),
    des: t(`team.${team}.des`),
  });
}

/** Red is a diamond, blue is a circle. Drawn in the current text colour. */
export function TeamMark({ team, size = 14, className }: { team: Team; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={cx("shrink-0", className)} aria-hidden>
      {team === "red" ? <path d="M8 .5 15.5 8 8 15.5.5 8z" /> : <circle cx="8" cy="8" r="7" />}
    </svg>
  );
}

/** Solid tag in the team's colour: shape + a word. */
export function TeamTag({ team, children, className }: { team: Team; children: React.ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5  px-2.5 py-1 text-sm font-semibold leading-none", TEAM_BG[team], className)}>
      <TeamMark team={team} size={11} />
      {children}
    </span>
  );
}

/** One camp's number: found, left to find, points. Ink outline = its turn. */
export function TeamScore({ team, value, label, active }: { team: Team; value: number; label: string; active: boolean }) {
  const words = useTeamWords()(team);
  return (
    <div
      aria-label={`${words.name} : ${value} ${label}`}
      className={cx(
        "flex w-14 shrink-0 min-[22rem]:w-17 flex-col items-center justify-center rounded-control py-1 sm:w-24 short:sm:w-15",
        TEAM_BG[team],
        active && "outline-3 outline-hot"
      )}
    >
      <span className="flex items-center gap-1.5 font-display text-2xl leading-none tabular-nums sm:text-3xl">
        <TeamMark team={team} size={14} />
        {value}
      </span>
      <span className="text-xs font-medium leading-tight sm:text-sm short:!text-xs">{label}</span>
    </div>
  );
}

/* ── Text that fits ─────────────────────────────────────────────────────── */

const LEADING = 1.1;
/** As narrow as letters get before a word is cut. */
const SQUEEZE = 0.78;
let pen: CanvasRenderingContext2D | null = null;

interface Fit {
  size: number;
  /** Horizontal squeeze, 1 = none. */
  squeeze: number;
  lines: string[];
}

/** The biggest size at which `text` fits the box. Lines break at spaces and
 *  hyphens; a word that's still too long is squeezed a little, and cut with a
 *  hyphen only when nothing else works. */
function fitText(text: string, w: number, h: number, min: number, max: number, font: string): Fit {
  pen ??= document.createElement("canvas").getContext("2d");
  const measure = (s: string, size: number) => {
    if (!pen) return s.length * size * 0.62;
    pen.font = font.replace("$", String(size));
    return pen.measureText(s).width;
  };
  const words = text.split(/\s+|(?<=-)/).filter(Boolean);
  const wrap = (parts: string[], size: number, squeeze: number, force = false): string[] | null => {
    const lines: string[] = [];
    for (const p of parts) {
      const last = lines[lines.length - 1];
      const joined = last === undefined ? p : last + (last.endsWith("-") ? "" : " ") + p;
      if (last !== undefined && measure(joined, size) * squeeze <= w) lines[lines.length - 1] = joined;
      else if (force || measure(p, size) * squeeze <= w) lines.push(p);
      else return null;
    }
    return force || lines.length * size * LEADING <= h ? lines : null;
  };
  for (const squeeze of [1, 0.9, SQUEEZE]) {
    for (let size = max; size >= min; size--) {
      const lines = wrap(words, size, squeeze);
      if (lines) return { size, squeeze, lines };
    }
  }
  // Even pieces: "MOUS-TACHE", not "MOUSTAC-HE".
  const cut = (size: number) =>
    words.flatMap((word) => {
      const pieces = Math.ceil((measure(word, size) * SQUEEZE * 1.15) / w);
      const len = Math.ceil(word.length / pieces);
      return Array.from({ length: Math.ceil(word.length / len) }, (_, i) => {
        const piece = word.slice(i * len, (i + 1) * len);
        return (i + 1) * len < word.length ? piece + "-" : piece;
      });
    });
  // Going a little under `min` beats hiding letters.
  const floor = Math.min(min, 9);
  for (let size = Math.min(max, 20); size >= floor; size--) {
    const lines = wrap(cut(size), size, SQUEEZE);
    if (lines && (lines.length <= 3 || size <= min)) return { size, squeeze: SQUEEZE, lines };
  }
  return { size: floor, squeeze: SQUEEZE, lines: wrap(cut(floor), floor, SQUEEZE, true)! };
}

/** Measuring before the web font arrives gives wrong widths: measure again. */
function useFontsReady() {
  const [ready, setReady] = useState(() => document.fonts?.status === "loaded");
  useEffect(() => {
    let on = true;
    void document.fonts?.ready.then(() => on && setReady(true));
    return () => {
      on = false;
    };
  }, []);
  return ready;
}

/** Fills its parent with `text`, as big as it goes between `min` and `max` px. */
export function FitText({
  text,
  min = 12,
  max = 40,
  display,
  className,
}: {
  text: string;
  min?: number;
  max?: number;
  /** Use the display face (min 20px). */
  display?: boolean;
  className?: string;
}) {
  const { ref, width, height } = useSize<HTMLDivElement>();
  const ready = useFontsReady();
  const fit = useMemo(
    () =>
      width && height
        ? fitText(text, width, height, min, max, '$px "Pebble Pixel"')
        : null,
    [text, width, height, min, max, display, ready]
  );
  return (
    <div ref={ref} className={cx("relative min-h-0 min-w-0", display ? "font-display" : "font-bold", className ?? "h-full w-full")}>
      <span className="sr-only">{text}</span>
      {fit && (
        <span
          aria-hidden
          className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden whitespace-nowrap"
          style={{ fontSize: fit.size, lineHeight: LEADING, transform: fit.squeeze < 1 ? `scaleX(${fit.squeeze})` : undefined, marginInline: fit.squeeze < 1 ? "-15%" : undefined }}
        >
          {fit.lines.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </span>
      )}
    </div>
  );
}

/** m:ss */
export const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
