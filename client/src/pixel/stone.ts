// Things carved in stone: the letters of the title and the thirteen game runes.

import type { GameId } from "@shared";
import { clamp, hash, noise } from "./math";
import { MOON, dither, tone, warm, type Light, type Surface } from "./surface";

/* ── Title letters: distance to a skeleton gives the relief ───────────────── */
const STROKES: Record<string, { w: number; s: number[][]; a: number[][] }> = {
  P: { w: 0.62, s: [[0, 0, 0, 1], [0, 0, 0.34, 0], [0, 0.52, 0.34, 0.52]], a: [[0.34, 0.26, 0.26]] },
  E: { w: 0.52, s: [[0, 0, 0, 1], [0, 0, 0.5, 0], [0, 0.5, 0.4, 0.5], [0, 1, 0.5, 1]], a: [] },
  B: { w: 0.62, s: [[0, 0, 0, 1], [0, 0, 0.3, 0], [0, 0.48, 0.34, 0.48], [0, 1, 0.34, 1]], a: [[0.3, 0.24, 0.24], [0.34, 0.74, 0.26]] },
  L: { w: 0.5, s: [[0, 0, 0, 1], [0, 1, 0.48, 1]], a: [] },
};
export interface Letter {
  w: number;
  margin: number;
  /** Distance to the next letter. */
  adv: number;
  /** x, y, normal (3), albedo (negative: outline). */
  px: number[][];
}
export function stoneLetter(ch: string, h: number, seed: number): Letter {
  const st = STROKES[ch], th = h * 0.165, M = Math.ceil(th) + 2, w = Math.ceil(st.w * h + M * 2), H = h + M * 2;
  const d = new Float32Array(w * H).fill(9), px: number[][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
    const X = (x - M) / h, Y = (y - M) / h;
    let m = 9;
    for (const [a, b, c, e] of st.s) {
      const vx = c - a, vy = e - b, k = clamp(((X - a) * vx + (Y - b) * vy) / (vx * vx + vy * vy));
      m = Math.min(m, Math.hypot(X - a - vx * k, Y - b - vy * k));
    }
    for (const [a, b, r] of st.a) if (X >= a) m = Math.min(m, Math.abs(Math.hypot(X - a, Y - b) - r));
    d[y * w + x] = (m * h) / (th * (0.93 + 0.17 * noise(x * 0.14 + seed * 9, y * 0.14)));
  }
  const at = (x: number, y: number) => {
    const q = d[clamp(y, 0, H - 1) * w + clamp(x, 0, w - 1)];
    return q >= 1 ? 0 : Math.min(1, Math.sqrt(1 - q * q) * 1.18);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
    const q = d[y * w + x];
    if (q > 1.22) continue;
    if (q > 1) {
      px.push([x, y, 0, 0, 0, -1]);
      continue;
    }
    const nx = (at(x - 1, y) - at(x + 1, y)) * th * 0.42, ny = (at(x, y - 1) - at(x, y + 1)) * th * 0.42, n = Math.hypot(nx, ny, 1);
    const crack = Math.abs(noise(x * 0.13 + seed * 5, y * 0.13) - 0.5) < 0.012 ? -0.35 : 0, g = hash(x + seed * 31, y);
    px.push([x, y, nx / n, ny / n, 1 / n, clamp(0.7 + (g > 0.93 ? 0.16 : g < 0.06 ? -0.2 : 0) + crack, 0.1, 1)]);
  }
  return { w, margin: M, adv: st.w * h + th * 2 + h * 0.07, px };
}
export function drawLetter(s: Surface, m: Letter, x: number, y: number, L: Light | null) {
  x = Math.round(x) - m.margin;
  y = Math.round(y) - m.margin;
  for (const [a, b, nx, ny, nz, alb] of m.px) {
    const X = x + a, Y = y + b;
    if (alb < 0) s.put(X, Y, 0);
    else s.put(X, Y, tone(0.2 + alb * (0.2 + 0.92 * Math.max(0, nx * MOON.x + ny * MOON.y + nz * MOON.z)), warm(L, X, Y, nx, ny, nz * 0.55) * alb, dither(X, Y)));
  }
}

/* ── Runes: one per game, 11 x 11 ─────────────────────────────────────────── */
export const RUNES: Record<GameId | "sandbox", string[]> = Object.fromEntries(
  Object.entries({
    bombparty: ".......##..|......#..#.|.....#.....|...#####...|..#######..|.##..#####.|.#..######.|.#########.|.#########.|..#######..|...#####...",
    petitbac: ".........#.|........###|.......###.|......###..|.....###...|....###....|...###.....|..###......|..##.......|.#.........|#..########",
    sixquiprend: "#.........#|##.......##|.#########.|..#######..|..#.###.#..|..#######..|...#####...|...#####...|...#.#.#...|...#####...|....###....",
    codenames: "...#####...|..#######..|..#######..|###########|...........|.###...###.|#####.#####|#.#######.#|#####.#####|.###...###.|...........",
    skyjo: "####...####|#..#...#..#|#..#...#..#|####...####|...........|####...####|####...#..#|####...#..#|####...####|...........|..#######..",
    gartic: "........##.|.......####|......####.|.....####..|....###....|...##......|..###......|.####......|.####......|###........|#..........",
    devine9: "...#####...|..##...##..|..##...##..|..##...##..|...######..|.......##..|......##...|.....##....|....##.....|...........|....##.....",
    spyfall: "...####....|..#....#...|.#..##..#..|.#.#....#..|.#.#....#..|.#......#..|..#....#...|...####.#..|........##.|.........##|..........#",
    complots: "...........|###########|#.#######.#|#..##.##..#|###.....###|.#########.|.###...###.|..##...##..|..#######..|...#####...|.....#.....",
    chateau: "#.#.....#.#|###.....###|###..#..###|###.###.###|###########|###########|####.#.####|####...####|####...####|####...####|####...####",
    loveletter: "...........|.####.####.|###########|###########|###########|.#########.|..#######..|...#####...|....###....|.....#.....|...........",
    uno: "..######...|.#......#..|.#......#..|.#...######|.#..#......|.#..#..##..|.#..#.####.|.####.####.|....#..##..|....#......|....######.",
    exploding: "#.........#|##.......##|###########|###########|##..###..##|##..###..##|###########|#####.#####|.###.#.###.|..#######..|...........",
    sandbox: "...........|....###....|....#.#....|....###....|...........|.#########.|.#.......#.|.#########.|...........|####...####|####...####",
  }).map(([k, v]) => [k, v.split("|")])
) as Record<GameId | "sandbox", string[]>;

/** A pebble with a game carved in it. `glow` 0 to 1 lights the carving up. */
export function drawRune(s: Surface, id: GameId | "sandbox", cx: number, cy: number, scale: number, glow: number) {
  const seed = id.length * 3 + id.charCodeAt(0), art = RUNES[id];
  const rx = (11 + hash(seed, 1) * 1.4) * scale, ry = (9.4 + hash(seed, 2)) * scale;
  const L: Light | null = glow > 0.05 ? { x: cx, y: cy + ry * 0.8, z: 12, r: rx, i: glow } : null;
  s.shadow(cx, Math.round(cy + ry), rx * 0.9, Math.max(2, Math.round(scale * 1.4)));
  for (let y = -Math.ceil(ry) - 1; y <= ry + 1; y++) for (let x = -Math.ceil(rx) - 2; x <= rx + 2; x++) {
    const u = x / (rx * (1 + 0.05 * Math.sin(seed + y * 0.12))), v = y / ry, r = Math.abs(u) ** 2.4 + Math.abs(v) ** 2.4;
    if (r > 1) continue;
    const nz = Math.sqrt(1 - r), X = Math.round(cx + x), Y = Math.round(cy + y), sp = hash(x + seed * 60, y);
    s.put(X, Y, tone(0.22 + (0.66 + hash(seed, 5) * 0.2 + (sp > 0.95 ? 0.15 : sp < 0.05 ? -0.14 : 0)) * (0.12 + 0.72 * Math.max(0, u * MOON.x + v * MOON.y + nz * MOON.z)), warm(L, X, Y, u, v, nz) * 0.62, dither(X, Y)));
  }
  const p = Math.max(1, Math.round(scale)), x0 = Math.round(cx - 5.5 * p), y0 = Math.round(cy - 5.5 * p);
  art.forEach((row, b) => {
    for (let a = 0; a < row.length; a++) {
      if (row[a] !== "#") continue;
      const last = art[b + 1]?.[a] !== "#", first = art[b - 1]?.[a] !== "#";
      s.rect(x0 + a * p, y0 + b * p, p, p, glow > 0.55 ? 8 : glow > 0.2 ? 7 : 0);
      if (glow > 0.55 && first) s.rect(x0 + a * p, y0 + b * p, p, 1, 5);
      if (last) s.rect(x0 + a * p, y0 + (b + 1) * p, p, 1, glow > 0.4 ? 6 : 5);
    }
  });
}
