// The pebble spirits: the players. Each body is a lit volume (we compute its
// normals), so moonlight and firelight turn around it whatever its size.

import type { SpiritId } from "@shared";
import { clamp, hash, lerp, noise, rnd } from "./math";
import { MOON, Stage, dither, tone, warm, LIGHT, type Light, type Surface } from "./surface";

interface Shape {
  /** Body half-width and half-height at scale 1. */
  rx: number;
  ry: number;
  /** How light the stone is, 0 to 1. */
  alb: number;
  /** The note it sings (step of the scale). */
  note: number;
}
export const SHAPES: Record<SpiritId, Shape> = {
  pousse: { rx: 11, ry: 10, alb: 0.62, note: 0 },
  mousse: { rx: 13, ry: 11, alb: 0.5, note: 2 },
  corne: { rx: 11, ry: 12, alb: 0.4, note: 4 },
  braise: { rx: 12, ry: 11, alb: 0.34, note: 1 },
  amanite: { rx: 9, ry: 9, alb: 0.86, note: 6 },
  lanterne: { rx: 11, ry: 10, alb: 0.45, note: 3 },
  quartz: { rx: 12, ry: 10, alb: 0.7, note: 7 },
  minuit: { rx: 10, ry: 11, alb: 0.3, note: 5 },
  cyclope: { rx: 12, ry: 12, alb: 0.55, note: 1 },
  neige: { rx: 12, ry: 11, alb: 0.6, note: 8 },
  couronne: { rx: 11, ry: 11, alb: 0.5, note: 4 },
  lapin: { rx: 10, ry: 10, alb: 0.8, note: 7 },
  epine: { rx: 12, ry: 10, alb: 0.42, note: 2 },
  fleur: { rx: 10, ry: 10, alb: 0.66, note: 5 },
  bandeau: { rx: 12, ry: 11, alb: 0.46, note: 0 },
  craie: { rx: 11, ry: 11, alb: 1.15, note: 3 },
};

export type Mood = "" | "joie" | "peur" | "colere" | "ko";

interface Draw {
  s: Surface;
  L: Light | null;
  t: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  foot: number;
  k: number;
}

export class Spirit implements Shape {
  rx: number;
  ry: number;
  alb: number;
  note: number;
  /** Height above the ground, its speed, squash and its speed. */
  z = 0;
  vz = 0;
  sq = 0;
  private vsq = 0;
  /** Where it looks, -1 to 1. */
  lx = 0;
  ly = 0;
  blink = rnd(1, 4);
  mood: Mood = "";
  private mt = 0;
  rot = 0;
  spin = false;
  /** 0 clean, 1 black with soot. */
  soot = 0;
  still = false;
  seed: number;
  onland?: (force: number) => void;

  constructor(readonly id: SpiritId, public x: number, public y: number, public k = 1) {
    const f = SHAPES[id];
    this.rx = f.rx;
    this.ry = f.ry;
    this.alb = f.alb;
    this.note = f.note;
    this.seed = hash(f.note * 7 + f.rx, f.ry + id.length) * 100;
  }
  hop(v = 70) {
    if (this.z > 0.5) return;
    this.vz = v;
    this.sq = 0.24;
    this.vsq = -1;
  }
  feel(mood: Mood, seconds = 1.2) {
    this.mood = mood;
    this.mt = seconds;
  }
  step(dt: number, s: Stage, look?: { x: number; y: number } | null) {
    if (this.z > 0 || this.vz > 0) {
      this.vz -= 330 * dt;
      this.z += this.vz * dt;
      if (this.spin) this.rot += dt * 13;
      if (this.z <= 0) {
        const f = Math.min(2.4, -this.vz / 90);
        this.z = this.vz = this.rot = 0;
        this.spin = false;
        this.sq = Math.min(0.42, 0.2 * f + 0.1);
        this.vsq = 0;
        s.dust(this.x, this.y, this.rx * this.k, Math.round(5 * f));
        this.onland?.(f);
      }
    }
    this.vsq += (-this.sq * 210 - this.vsq * 11) * dt;
    this.sq = clamp(this.sq + this.vsq * dt, -0.45, 0.5);
    if ((this.blink -= dt) < -0.13) this.blink = rnd(1.4, 5);
    if (this.mt > 0 && (this.mt -= dt) <= 0) this.mood = "";
    if (look) {
      const dx = look.x - this.x, dy = look.y - (this.y - this.ry), n = Math.hypot(dx, dy) || 1;
      this.lx = lerp(this.lx, dx / n, 0.2);
      this.ly = lerp(this.ly, dy / n, 0.2);
    }
  }
  hit(x: number, y: number) {
    return Math.abs(x - this.x) < this.rx * this.k + 3 && y < this.y + 3 && y > this.y - this.z - this.ry * 2.4 * this.k;
  }

  draw(s: Surface, L: Light | null, t: number) {
    const k = this.k, br = this.still ? 0 : Math.sin(t * 2.1 + this.seed) * 0.025;
    const rx = this.rx * k * (1 + this.sq * 0.75 - br), ry = this.ry * k * (1 - this.sq + br);
    const cx = Math.round(this.x), foot = Math.round(this.y - this.z), cy = foot - ry - 1;
    s.shadow(cx, Math.round(this.y), Math.max(2, rx * (1 - this.z / 160)), 2);
    const o: Draw = { s, L, t, cx, cy, rx, ry, foot, k }, F = FEATURES[this.id];
    F.back?.call(this, o);
    for (const d of [-1, 1]) { // feet
      const fx = Math.round(cx + d * rx * 0.42), fw = Math.max(3, Math.round(3 * k));
      s.rect(fx - (fw >> 1), foot - 1, fw, 1, 1);
      s.rect(fx - (fw >> 1), foot, fw, 1, 0);
      if (this.z > 2) s.put(fx, foot + 1, 0);
    }
    const c = Math.cos(this.rot), sn = Math.sin(this.rot), R = Math.ceil(Math.max(rx, ry)) + 2;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const X = x * c + y * sn, Y = -x * sn + y * c, v = Y / ry;
      const u = X / (rx * (1 + v * 0.1 + 0.035 * Math.sin(this.seed + v * 3 + X * 0.1)));
      const r = Math.abs(u) ** 2.35 + Math.abs(v) ** 2.35, px = cx + x, py = Math.round(cy + y);
      if (py > foot) continue;
      if (r > 1) {
        if (r < 1 + 2.6 / Math.min(rx, ry)) s.put(px, py, 0);
        continue;
      }
      const nz = Math.sqrt(1 - r), gx = Math.round(X / k), gy = Math.round(Y / k), sp = hash(gx + 90, gy + this.seed * 9);
      const skin = F.skin?.call(this, o, u, v, gx, gy);
      if (typeof skin === "object") {
        s.put(px, py, skin.i);
        continue;
      }
      const alb = skin ?? clamp(this.alb + (sp > 0.95 ? -0.13 : sp < 0.03 ? 0.1 : 0) - this.soot * 0.45, 0.1, 1.15);
      const moon = Math.max(0, u * MOON.x + v * MOON.y + nz * MOON.z), rim = nz < 0.42 && u * MOON.x + v * MOON.y > 0.3 ? 0.34 : 0;
      s.put(px, py, tone(0.16 + alb * (0.18 + 0.64 * moon) + rim * (0.5 + alb), warm(L, px, py, u, v, nz + 0.12) * (0.42 + alb * 0.75), dither(px, py)));
    }
    this.face(o);
    F.front?.call(this, o);
  }

  private face({ s, cx, cy, rx, ry, k }: Draw) {
    if (Math.abs(this.rot) > 1.4 && Math.abs(this.rot % 6.28) < 4.9) return;
    const m = this.mood, one = this.id === "cyclope", pale = this.id === "craie";
    const w = Math.max(3, Math.round((one ? 7 : 4) * k)), h = Math.max(4, Math.round((one ? 7 : m === "peur" ? 6 : 5) * k));
    const gap = Math.round(rx * 0.36), ey = Math.round(cy - ry * 0.12 + this.ly * 1.5), ox = Math.round(this.lx * rx * 0.2);
    for (const d of one ? [0] : [-1, 1]) {
      const x0 = cx + ox + d * gap - (w >> 1), y0 = ey - (h >> 1);
      if (m === "ko") {
        for (let a = 0; a < 4; a++) {
          s.put(x0 + a, y0 + a, 5);
          s.put(x0 + 3 - a, y0 + a, 5);
        }
        continue;
      }
      if (m === "joie") {
        for (let a = 0; a < w; a++) s.put(x0 + a, ey + (a === 0 || a === w - 1 ? 1 : 0), pale ? 0 : 5);
        continue;
      }
      if (this.blink <= 0 && m !== "peur") {
        s.rect(x0, ey + 1, w, 1, 0);
        continue;
      }
      for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
        if ((a === 0 || a === w - 1) && (b === 0 || b === h - 1)) continue;
        s.put(x0 + a, y0 + b, pale ? 0 : 5);
      }
      const pw = m === "peur" ? 1 : Math.max(2, Math.round((one ? 3 : 2) * k));
      s.rect(x0 + Math.round((w - pw) / 2 + this.lx * (w - pw) * 0.5), y0 + Math.round((h - pw) / 2 + this.ly * (h - pw) * 0.42), pw, pw, pale ? 8 : 0);
      if (m === "colere") for (let a = 0; a < w; a++) s.put(x0 + a, y0 + ((d < 0 ? a > w / 2 : a < w / 2) ? 1 : 0), 0);
    }
    const my = ey + Math.round((one ? 6 : 4.5) * k);
    if (m === "peur") s.rect(cx + ox - 1, my, 3, 2, 0);
    else if (m) s.rect(cx + ox - 1, my, 3, 1, 0);
    if (m === "joie") s.put(cx + ox, my + 1, 7);
  }
}

/** A bit of horn, ear or petal at (x, y), lit like the rest. */
const bit = (o: Draw, x: number, y: number, c: number, nx = 0, ny = -0.6) => {
  x = Math.round(x);
  y = Math.round(y);
  o.s.put(x, y, tone(c * (0.35 + 0.65 * Math.max(0.2, nx * MOON.x + ny * MOON.y + 0.45)), warm(o.L, x, y, nx, ny, 0.7) * (0.4 + c * 0.6), dither(x, y)));
};
const sprite = (s: Surface, rows: string[], cx: number, y: number, key: Record<string, number>, k: number) => {
  const w = rows[0].length;
  for (let b = 0; b < Math.round(rows.length * k); b++) for (let a = 0; a < Math.round(w * k); a++) {
    const c = key[rows[Math.min(rows.length - 1, (b / k) | 0)][Math.min(w - 1, (a / k) | 0)]];
    if (c !== undefined) s.put(cx - Math.round((w * k) / 2) + a, y + b, c);
  }
};

interface Feature {
  back?: (this: Spirit, o: Draw) => void;
  /** Another albedo for this spot, or a flat colour. */
  skin?: (this: Spirit, o: Draw, u: number, v: number, gx: number, gy: number) => number | { i: number } | undefined;
  front?: (this: Spirit, o: Draw) => void;
}
const live = (s: Surface) => (s instanceof Stage ? s : null);

const FEATURES: Record<SpiritId, Feature> = {
  pousse: {
    front({ s, t, cx, cy, ry, k }) {
      const y = Math.round(cy - ry), sw = Math.round(Math.sin(t * 1.7) * 1.2 - this.lx - this.vz * 0.01), h = Math.round(6 * k);
      for (let i = 0; i < h; i++) s.put(cx + Math.round((sw * i) / h), y - i, 4);
      for (const [d, n] of [[-1, 6], [1, 5]]) for (let i = 1; i <= n * k; i++) {
        const th = i < 2 || i > n * k - 1 ? 1 : 2;
        for (let j = 0; j < th; j++) s.put(cx + sw + d * i, y - h - 1 - Math.round(Math.sin((i / (n * k)) * 2.2) * 2 * k) + j, j ? 4 : 5);
      }
    },
  },
  mousse: {
    skin(_o, u, v, gx, gy) {
      const e = -0.18 + Math.sin(gx * 0.9 + this.seed) * 0.13 + noise(gx * 0.5, this.seed) * 0.16;
      if (v < e) return hash(gx, gy) > 0.6 ? 1 : hash(gx, gy + 3) > 0.45 ? 0.62 : 0.34;
      if (v < e + 0.1) return { i: 0 };
      return void u;
    },
    front({ s, cx, cy, rx, ry, k }) {
      const x = Math.round(cx + rx * 0.45), y = Math.round(cy - ry * 0.9);
      s.rect(x, y - 3, 1, 4, 5);
      s.rect(x - 2, y - 5, 5, 2, 7);
      s.rect(x - 1, y - 6, 3, 1, 8);
      for (let i = -3; i < 3; i++) s.put(cx + i * 3 * k, cy - ry - (hash(i, 4) > 0.5 ? 1 : 0), 4);
    },
  },
  corne: {
    back(o) {
      const { cx, cy, rx, ry, k } = o;
      for (const d of [-1, 1]) for (let i = 0; i <= 13 * k; i++) {
        const q = i / (13 * k), th = Math.round((1 - q) * 3 * k) + 1;
        for (let a = 0; a < th; a++) bit(o, cx + d * (rx * 0.5 + Math.sin(q * 2.1) * 7 * k) + a - th / 2, cy - ry * 0.72 - q * 11 * k, i % 4 === 3 ? 0.6 : 1.1, d * 0.4);
      }
    },
  },
  braise: {
    skin(o, u, v) {
      const a = Math.abs(u - 0.32 * Math.sin(v * 5.2 + 0.7) - 0.16), b = Math.abs(v + 0.5 - 0.35 * Math.sin(u * 4));
      if ((a < 0.07 && v < 0.9) || (b < 0.07 && u > 0.1)) return { i: 0.75 + 0.25 * Math.sin(o.t * 3 + v * 4) > 0.86 ? 8 : 7 };
      if (a < 0.17 || (b < 0.15 && u > 0.05)) return { i: 6 };
    },
    front({ s, cx, cy, ry }) {
      if (Math.random() < 0.08) live(s)?.add({ x: cx + rnd(-6, 6), y: cy - ry, vy: rnd(-22, -10), life: 0.9, c: [8, 7, 6], sway: 2 });
    },
  },
  amanite: {
    front({ s, L, cx, cy, ry, k }) {
      const w = 14 * k * (1 + this.sq * 0.5), h = 10 * k * (1 - this.sq * 0.6), by = Math.round(cy - ry * 0.42);
      for (let y = -Math.ceil(h); y <= 1; y++) for (let x = -Math.ceil(w); x <= w; x++) {
        const v = y / h, u = x / w, r = Math.abs(u) ** 2.2 + Math.min(0, v) ** 2;
        if (r > 1) {
          if (r < 1.17) s.put(cx + x, by + y, 0);
          continue;
        }
        if (y === 1) {
          s.put(cx + x, by + 1, Math.abs(u) > 0.93 ? 0 : 1);
          continue;
        }
        const spot = [[-0.55, -0.42, 0.17], [0.05, -0.72, 0.2], [0.6, -0.36, 0.15], [-0.05, -0.2, 0.1]].some(([a, b, q]) => (u - a) ** 2 * 1.7 + (v - b) ** 2 < q * q);
        const l = clamp(0.5 + (u * MOON.x - v * 0.8) * 0.5 + warm(L, cx + x, by + y, u, v, 0.6) * 0.6) - this.soot * 0.4, b = dither(cx + x, by + y);
        s.put(cx + x, by + y, spot ? (l > 0.42 ? 5 : 4) : l + b * 0.22 > 0.92 ? 8 : l + b * 0.2 > 0.46 ? 7 : 6);
      }
    },
  },
  lanterne: {
    front({ s, t, cx, cy, ry, k }) {
      const sw = Math.sin(t * 2.3 + this.seed) * 1.5 - this.sq * 8;
      let x = cx, y = cy - ry;
      for (let i = 0; i <= 12 * k; i++) {
        const q = i / (12 * k);
        x = Math.round(cx + Math.sin(q * 1.9) * 11 * k + sw * q);
        y = Math.round(cy - ry + 1 - Math.sin(q * 2.35) * 10 * k);
        s.put(x, y, 4);
      }
      y += 3;
      const g = 6 + Math.sin(t * 5) * 0.8;
      for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) {
        const d = Math.hypot(a, b);
        if (d < g && d > 2.4 && dither(x + a, y + b) > d / g - 0.42) s.map(x + a, y + b, LIGHT);
      }
      s.rect(x - 1, y - 2, 3, 5, 8);
      s.rect(x - 2, y - 1, 5, 3, 8);
      s.rect(x - 1, y - 1, 2, 2, 5);
    },
  },
  quartz: {
    back({ s, cx, cy, ry, k }) {
      for (const [dx, w, h, a] of [[-7, 3, 9, -0.35], [6, 3, 11, 0.35], [-1, 4, 15, -0.02]]) for (let i = 0; i < h * k; i++) {
        const q = i / (h * k), ww = Math.round((q > 0.68 ? (1 - q) / 0.32 : 1) * w * k), x0 = Math.round(cx + dx * k + a * i), y = Math.round(cy - ry * 0.62 - i);
        for (let j = -ww; j <= ww; j++) s.put(x0 + j, y, j === -ww || j === ww ? 1 : j < -ww * 0.2 ? 3 : j < ww * 0.45 ? 4 : 5);
      }
      if (Math.random() < 0.02) live(s)?.add({ x: cx + rnd(-8, 8), y: cy - ry - rnd(4, 14), life: 0.4, star: true, c: [5, 5, 4] });
    },
  },
  minuit: {
    back({ s, t, cx, cy, rx, ry, k, foot }) {
      for (const d of [-1, 1]) for (let i = 0; i < 9 * k; i++) {
        const w = Math.round((1 - i / (9 * k)) * 4 * k), x = Math.round(cx + d * (rx * 0.58 + i * 0.15)), y = Math.round(cy - ry * 0.62 - i);
        for (let a = -w; a <= w; a++) s.put(x + a, y, Math.abs(a) >= w - 0.5 ? 3 : a * d < 0 && i < 6 * k ? 7 : 1);
      }
      const q = Math.sin(t * 1.9);
      for (let i = 0; i < 13 * k; i++) s.rect(Math.round(cx - rx * 0.8 - i * 0.7), Math.round(foot - 3 - Math.sin((i / k) * 0.2) * 9 * k + (q * i * 0.2) / k), 2, 2, i > 10 * k ? 5 : 2);
    },
  },
  cyclope: {
    front({ s, cx, cy, ry, k }) { // one tuft of hair
      for (const [d, n] of [[-3, 4], [0, 6], [3, 4]]) for (let i = 0; i < n * k; i++) s.put(cx + d * k * (0.4 + i * 0.09), cy - ry - i, i > n * k - 2 ? 5 : 4);
    },
  },
  neige: {
    skin(_o, _u, v, gx) {
      const e = -0.36 + Math.sin(gx * 0.8 + 1) * 0.1 + (gx % 5 === 0 ? 0.1 : 0);
      return v < e ? { i: v > e - 0.13 ? 4 : 5 } : undefined;
    },
    front({ s, cx, cy, ry, k }) {
      s.rect(cx - Math.round(6 * k), cy - ry - 1, Math.round(12 * k), 2, 5);
      s.rect(cx - Math.round(3 * k), cy - ry - 2, Math.round(7 * k), 1, 5);
      if (Math.random() < 0.05) live(s)?.add({ x: cx + rnd(-14, 14), y: cy - ry - 8, vy: 9, life: 1.8, c: [5, 5, 4], sway: 3 });
    },
  },
  couronne: {
    front({ s, cx, cy, ry, k }) {
      sprite(s, ["o....o....o", "oo..ooo..oo", "ooooooooooo", "owoorroowoo", "rrrrrrrrrrr"], cx, Math.round(cy - ry - 3.5 * k), { o: 8, r: 7, w: 5 }, k);
    },
  },
  lapin: {
    back(o) {
      const { cx, cy, rx, ry, k, t } = o, tw = Math.sin(t * 1.3 + this.seed) > 0.93 ? 2 : 0;
      for (const d of [-1, 1]) for (let i = 0; i < 15 * k; i++) {
        const q = i / (15 * k), w = Math.max(1, Math.round((q > 0.8 ? 1.4 : 2.4) * k)), x = Math.round(cx + d * (rx * 0.42 + q * (2 + (d > 0 ? tw : 0)) * k)), y = Math.round(cy - ry * 0.75 - i);
        for (let a = -w; a <= w; a++) {
          if (Math.abs(a) < w && q > 0.2 && q < 0.8 && w > 1) o.s.put(x + a, y, 7);
          else bit(o, x + a, y, 1, a * 0.3);
        }
      }
    },
  },
  epine: {
    back(o) {
      const { cx, cy, rx, ry, k } = o;
      for (let n = 0; n < 9; n++) {
        const a = Math.PI * (1.02 + (n / 8) * 0.96), len = (6 + (n % 2) * 2) * k;
        for (let i = 0; i < len; i++) {
          const w = (1 - i / len) * 2.2 * k, x = cx + Math.cos(a) * (rx - 1 + i), y = cy + Math.sin(a) * (ry - 1 + i);
          for (let j = -w; j <= w; j++) bit(o, x - Math.sin(a) * j, y + Math.cos(a) * j, i > len - 3 ? 1.2 : 0.7, Math.cos(a) * 0.6, Math.sin(a) * 0.6);
        }
      }
    },
  },
  fleur: {
    front({ s, t, cx, cy, ry, k }) {
      const x0 = Math.round(cx + 1 + Math.sin(t * 1.5) * 0.8), y0 = Math.round(cy - ry - 4 * k), R = 5.4 * k;
      s.rect(cx, y0, 1, Math.round(5 * k), 4);
      for (let y = -7 * k; y <= 7 * k; y++) for (let x = -7 * k; x <= 7 * k; x++) {
        const d = Math.hypot(x, y), a = Math.atan2(y, x), e = R * (0.78 + 0.3 * Math.cos(a * 5 + 1.5));
        if (d < 2.1 * k) s.put(x0 + x, y0 + y, 5);
        else if (d < e) s.put(x0 + x, y0 + y, y < 0 ? 8 : 7);
        else if (d < e + 1) s.put(x0 + x, y0 + y, 6);
      }
    },
  },
  bandeau: {
    back({ s, t, cx, cy, rx, ry, k }) {
      for (const [d, l] of [[0, 9], [3, 7]]) for (let i = 0; i < l * k; i++) s.rect(Math.round(cx - rx * 0.92 - i), Math.round(cy - ry * 0.4 + d * k * (i / (l * k)) + Math.sin(t * 4 - i * 0.5) * 1.2), 1, 2, i % 3 ? 7 : 6);
    },
    skin(_o, u, v) {
      if (v > -0.66 && v < -0.34) return { i: v < -0.56 ? 8 : v > -0.42 ? 6 : 7 };
      return void u;
    },
  },
  craie: {
    front({ s, cx, cy, rx, ry, k }) { // two rosy cheeks
      for (const d of [-1, 1]) s.rect(Math.round(cx + d * rx * 0.62 - k), Math.round(cy + ry * 0.24), Math.round(2 * k) + 1, Math.max(1, Math.round(1.5 * k)), 8);
    },
  },
};
