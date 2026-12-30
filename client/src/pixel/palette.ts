// The whole game is drawn with nine colours: six night tones (0 dark to 5 bone)
// and three ember tones (6 to 8). Cold is scenery, warm is what matters: your
// turn, danger, the main button. A palette ("ambiance") swaps all nine at once.

import { useSyncExternalStore } from "react";

export const PALETTES = {
  encre: ["#0b0911", "#191426", "#2d2541", "#5d5276", "#b3a6bb", "#f7ead6", "#7b1734", "#f2443f", "#ffa56b"],
  lac: ["#070d14", "#0d1c27", "#173441", "#33656e", "#8bb8a9", "#f1f0d3", "#7a1f3a", "#ee5146", "#ffb478"],
  mousse: ["#090e0b", "#13201a", "#21382b", "#4d6d4b", "#a9ba85", "#f4efcf", "#69243f", "#ec6385", "#ffbfa3"],
  os: ["#0a0a0b", "#191819", "#302e2f", "#66605e", "#b1a99e", "#f3ead9", "#5e1014", "#ea4036", "#ff8a5c"],
} as const;
export type PaletteId = keyof typeof PALETTES;
export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[];
const KEY = "pebble.palette";

const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const pack = ([r, g, b]: number[]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

/** Colour index to RGBA, for canvases. From 16 up: player colours. 255: clear. */
export const LUT = new Uint32Array(256);
export const CLEAR = 255;

let current: PaletteId = "encre";
let rgb = PALETTES.encre.map(parse);
let timer = 0;
const subs = new Set<() => void>();

const tints: string[] = [];
/** Palette index of a player's colour. */
export function tintIndex(hex: string) {
  let i = tints.indexOf(hex);
  if (i < 0) {
    i = tints.length < 200 ? tints.push(hex) - 1 : 0;
    LUT[16 + i] = pack(parse(/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#b3a6bb"));
  }
  return 16 + i;
}

function paint() {
  const root = document.documentElement;
  rgb.forEach((c, i) => {
    LUT[i] = pack(c);
    root.style.setProperty(`--c${i}`, `rgb(${c.map(Math.round).join(" ")})`);
  });
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PALETTES[current][1]);
}

export const getPalette = () => current;

/** Seven steps, like an old console fading between two rooms. */
export function setPalette(id: PaletteId) {
  if (id === current) return;
  current = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* private mode */
  }
  const from = rgb, to = PALETTES[id].map(parse);
  let k = 0;
  clearInterval(timer);
  timer = window.setInterval(() => {
    k++;
    rgb = from.map((c, i) => c.map((v, j) => v + ((to[i][j] - v) * k) / 7));
    paint();
    if (k >= 7) {
      clearInterval(timer);
      subs.forEach((f) => f());
    }
  }, 50);
  subs.forEach((f) => f());
}

export function usePalette(): PaletteId {
  return useSyncExternalStore(onPalette, getPalette, getPalette);
}
export function onPalette(f: () => void) {
  subs.add(f);
  return () => void subs.delete(f);
}

// Before the first paint, so the page never flashes another ambiance.
try {
  const saved = localStorage.getItem(KEY) as PaletteId | null;
  if (saved && saved in PALETTES) current = saved;
} catch {
  /* private mode */
}
rgb = PALETTES[current].map(parse);
paint();
