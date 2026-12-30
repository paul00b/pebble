// The place where it all happens: a lake at night, mountains, pines, and a
// pebble shore that the fire lights up. Built once per size, redrawn each frame.

import { clamp, fbm, hash, noise, rnd } from "./math";
import { MOON, dither, tone, warm, type Light, type Stage } from "./surface";

export interface NightLayout {
  /** Water line. */
  hor: number;
  /** Where the shore starts. */
  base: number;
  moon: { x: number; y: number; r: number };
  /** Brightest colour of the moon trail on the water. */
  trail?: number;
  /** [x, height, foot y] */
  pines: number[][];
}

export class Night {
  private sky: Uint8Array;
  private trees: Uint8Array;
  private stars: number[][] = [];
  /** x, y, normal (3), albedo, cold light, buffer index */
  private ground: number[][] = [];
  private shooting: { x: number; y: number; d: number; t: number } | null = null;
  readonly hor: number;
  readonly base: number;
  readonly moon: NightLayout["moon"];
  private trail: number;

  constructor(private s: Stage, o: NightLayout) {
    const { W, H } = s, hor = (this.hor = Math.round(o.hor)), base = (this.base = Math.round(o.base)), m = (this.moon = o.moon);
    this.trail = o.trail ?? 5;
    const sky = (this.sky = new Uint8Array(W * H));
    for (let y = 0; y <= hor; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - m.x, y - m.y), k = y / hor, b = dither(x, y);
      if (d < m.r) {
        const u = (x - m.x) / m.r, v = (y - m.y) / m.r;
        sky[y * W + x] = fbm(u * 2.3 + 5, v * 2.3 + 2) <= 0.55 && 1.02 - Math.max(0, u * -0.5 + v * 0.55) * 0.5 + b * 0.2 > 0.84 ? 5 : 4;
        continue;
      }
      const cloud = clamp((fbm(x * 0.022 + 3, y * 0.09) - 0.5) * 3.2) * k;
      sky[y * W + x] = tone(0.03 + 0.24 * k ** 1.7 + 0.34 * Math.exp(-Math.max(0, d - m.r) / (m.r * 1.5)) + cloud * 0.13 * (0.4 + 0.6 * Math.exp(-d / (m.r * 6))), 0, b);
    }
    for (let i = 0; i < W * 0.24; i++) {
      const x = (hash(i, 1) * W) | 0, y = (hash(i, 2) ** 1.5 * hor * 0.8) | 0;
      if (Math.hypot(x - m.x, y - m.y) > m.r * 1.8) this.stars.push([x, y, hash(i, 3)]);
    }
    for (const [amp, f, lum, sd] of [[0.42, 0.013, 0.27, 11], [0.2, 0.026, 0.13, 47]]) for (let x = 0; x < W; x++) {
      const q = 1 - Math.abs(noise(x * f + sd) * 2 - 1), z = 1 - Math.abs(noise(x * f * 2.7 + sd) * 2 - 1);
      const top = hor - (q * 0.66 + z * 0.24 + noise(x * f * 9 + sd) * 0.1) * amp * hor;
      for (let y = Math.max(0, top | 0); y <= hor; y++) {
        const dep = y - top, facet = noise((x + dep * 0.9) * f * 5, y * 0.05 + sd) - noise((x + 3 + dep * 0.9) * f * 5, y * 0.05 + sd);
        const snow = amp > 0.3 && dep < amp * hor * 0.2 * (0.5 + noise(x * 0.3, sd)) ? 0.2 : 0;
        sky[y * W + x] = tone(lum + snow + clamp(facet * 2.4, -0.13, 0.24) + (dep / (hor - top + 1)) ** 2 * 0.12, 0, dither(x, y));
      }
    }
    this.trees = new Uint8Array(W * H).fill(255);
    for (const [tx, th, ty] of o.pines) for (let i = 0; i < th; i++) {
      const y = Math.round(ty - th + i), q = i / th, w = q * th * 0.23 * (0.6 + 0.62 * ((i % 7) / 7)) * (0.85 + 0.3 * hash(i, tx)), side = Math.sign(m.x - tx);
      for (let a = -Math.ceil(w); a <= w; a++) {
        const x = Math.round(tx + a);
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        this.trees[y * W + x] = a * side > w * 0.45 && hash(x, y) > 0.35 ? 2 : hash(x * 3, y) > 0.86 ? 1 : 0;
      }
    }
    const pebbles: number[][] = [], nrm = new Map<number, number[]>();
    const shore = (x: number) => base + Math.round(2.5 * Math.sin(x * 0.03 + 1) + 3 * noise(x * 0.05, 5));
    for (let i = 0; i < W * (H - base) * 0.03; i++) {
      const y = base + 2 + hash(i, 21) * (H - base + 6), r = (1.6 + ((y - base) / (H - base)) * 5.5) * (0.45 + hash(i, 22) ** 2 * 1.1);
      pebbles.push([hash(i, 23) * W, y, r * 1.35, r * 0.72, hash(i, 24)]);
    }
    pebbles.sort((a, b) => a[1] - b[1]);
    for (const [cx, cy, rx, ry, a] of pebbles) for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (x < 0 || x >= W || y < shore(x) || y >= H) continue;
      const u = (x - cx) / rx, v = (y - cy) / ry, q = u * u + v * v;
      if (q <= 1) nrm.set(y * W + x, [u * 0.55, v * 0.55, Math.sqrt(1 - q), v > 0.7 ? 0.05 : 0.2 + a * 0.3]);
    }
    for (let x = 0; x < W; x++) for (let y = Math.max(0, shore(x)); y < H; y++) {
      const n = nrm.get(y * W + x) ?? [0, -0.3, 0.6, 0.1];
      this.ground.push([x, y, n[0], n[1], n[2], n[3], 0.05 + n[3] * 0.62 * Math.max(0, n[0] * MOON.x + n[1] * MOON.y + n[2] * MOON.z), y * W + x]);
    }
  }

  draw(L: Light | null) {
    const { s, hor, moon } = this, { W, H, buf, t } = s;
    buf.set(this.sky);
    for (const [x, y, k] of this.stars) {
      const tw = Math.sin(t * (1 + k * 2.4) + k * 90);
      if (this.sky[y * W + x] >= 3) continue;
      s.put(x, y, k > 0.7 ? (tw > 0.2 ? 5 : 4) : tw > -0.4 ? 3 : 2);
      if (k > 0.965 && tw > 0.55) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) s.put(x + a, y + b, 3);
    }
    const p = this.shooting;
    if (p) {
      p.t += 1 / s.fps;
      for (let i = 0; i < 16; i++) s.put(p.x + (p.t * 130 - i) * p.d, p.y + (p.t * 130 - i) * 0.42, i < 2 ? 5 : i < 7 ? 4 : 3);
      if (p.t > 0.5) this.shooting = null;
    } else if (Math.random() < 0.0026) this.shooting = { x: rnd(W * 0.15, W * 0.8), y: rnd(4, hor * 0.3), d: Math.random() < 0.5 ? -1 : 1, t: 0 };
    for (let i = 0; i < W * hor; i++) if (this.trees[i] < 255) buf[i] = this.trees[i];

    const end = Math.min(H, this.base + 8); // water: rippled mirror, moon trail, fire glow
    for (let y = hor + 1; y < end; y++) {
      const d = y - hor, row = clamp(Math.round(hor - d * 1.55), 0, hor) * W, amp = 0.6 + d * 0.09;
      const o = Math.round(Math.sin(y * 1.15 + t * 2.1) * amp + Math.sin(y * 0.43 - t * 1.3) * amp);
      for (let x = 0; x < W; x++) {
        let c = buf[row + clamp(x + o, 0, W - 1)];
        if (c > 0 && (y & 1 || c > 3)) c--;
        const mx = Math.abs(x - moon.x) / (moon.r * (0.45 + d * 0.05)), g = noise(x * 0.19, y * 1.3 + t * 1.1);
        if (mx < 1.5 && g > 0.5 + mx * 0.22) c = Math.max(c, Math.min(this.trail, g > 0.64 + mx * 0.2 ? 5 : 4));
        else if (g > 0.8 && ((y * 7) & 3) === 0) c = Math.min(3, c + 1);
        if (L) {
          const q = Math.abs(x - L.x) / 34;
          if (q < 1) {
            const f = noise(x * 0.17 + 9, y * 1.2 + t * 1.6);
            if (f > 0.6 + q * 0.4 - d * 0.004) c = f > 0.75 ? 7 : 6;
          }
        }
        buf[y * W + x] = c;
      }
    }
    for (const [x, y, nx, ny, nz, alb, c, i] of this.ground) {
      const k = tone(c, warm(L, x, y, nx, ny - 0.1, nz) * (0.16 + alb), dither(x, y));
      buf[i] = k === 5 ? 8 : k;
    }
  }
}

/** Dark reeds in the corners, swaying. */
export function reeds(s: Stage, x0: number, n: number, h: number, dir: number) {
  for (let i = 0; i < n; i++) {
    const hh = h * (0.5 + hash(i, x0) * 0.6), x = x0 + dir * i * 4.6 + hash(i, 9) * 3, w = Math.sin(s.t * 1.1 + i * 0.7) * 2.2 + dir * hh * 0.14;
    for (let j = 0; j < hh; j++) {
      const q = j / hh, X = Math.round(x + w * q * q);
      s.put(X, s.H - j, 0);
      if (q < 0.55) s.put(X + 1, s.H - j, 0);
      if (i % 4 === 1 && q > 0.78 && q < 0.95) {
        s.rect(X - 1, s.H - j, 4, 1, 0);
        s.put(X + 1, s.H - j, 2);
      }
    }
  }
}
