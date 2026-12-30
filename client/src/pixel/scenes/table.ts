import { clamp, hash, noise, rnd } from "../math";
import { PALETTES, getPalette, tintIndex } from "../palette";
import { LIGHT, Stage, dither } from "../surface";

/** A box that gives light, in drawn pixels. */
interface Lamp {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  r: number;
  i: number;
  /** Printed colour of the light (deep, dim), for a team or a card colour. */
  tint?: [number, number];
}
interface Wave {
  x: number;
  y: number;
  t: number;
  life: number;
  k: number;
}
interface Firefly {
  x: number;
  y: number;
  a: number;
  s: number;
}

const HEX = /^#[0-9a-f]{6}$/i;
/** `--hue-green` to two dark shades of it, mixed with the night. */
function tints(name: string): [number, number] | undefined {
  const css = getComputedStyle(document.documentElement), hue = css.getPropertyValue(name).trim();
  if (!HEX.test(hue)) return;
  const night = PALETTES[getPalette()][1], ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  const mix = (k: number) => tintIndex(`#${[1, 3, 5].map((i) => Math.round(ch(night, i) + (ch(hue, i) - ch(night, i)) * k).toString(16).padStart(2, "0")).join("")}`);
  return [mix(0.4), mix(0.18)];
}

/**
 * The ground behind every screen: pebbles in the dark, really lit by what matters.
 * Anything with `data-light` (or the `outline-hot` of a selected card) lights the
 * stones around it. Kept darker than any text on top: warm tones stop at the ember.
 */
export class TableScene extends Stage {
  fps = 15;
  private ground = new Uint8Array(0);
  /** Relief of each pixel: normal x, normal y (-1 to 1), albedo. */
  private relief = new Float32Array(0);
  private lamps: Lamp[] = [];
  private waves: Wave[] = [];
  private flies: Firefly[] = [];
  private tick = 0;

  protected scale(w: number) {
    return w < 620 ? 3 : 4;
  }
  protected layout() {
    const { W, H } = this;
    this.ground = new Uint8Array(W * H).fill(1);
    this.relief = new Float32Array(W * H * 3);
    const n = Math.round((W * H) / 58);
    for (let i = 0; i < n; i++) {
      const cx = hash(i, 1) * W, cy = hash(i, 2) * H, rx = 2.5 + hash(i, 3) ** 2 * 7, ry = rx * (0.6 + hash(i, 4) * 0.25), a = 0.55 + hash(i, 5) * 0.45;
      for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(H - 1, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(W - 1, cx + rx); x++) {
        const u = (x - cx) / rx, v = (y - cy) / ry, q = u * u + v * v;
        if (q > 1) continue;
        const o = y * W + x;
        this.ground[o] = a > 0.72 && q > 0.66 && v > 0.3 && dither(x, y) > -0.1 ? 0 : 1;
        this.relief[o * 3] = u;
        this.relief[o * 3 + 1] = v;
        this.relief[o * 3 + 2] = a;
      }
    }
    this.flies = Array.from({ length: Math.round(clamp((W * H) / 5200, 5, 16)) }, (_, i) => ({ x: hash(i, 7) * W, y: hash(i, 8) * H, a: hash(i, 9) * 9, s: 0.6 + hash(i, 10) }));
  }

  /** A ring of light that runs over the stones. */
  wave(x: number, y: number, k = 1) {
    this.waves.push({ x: x / this.px, y: y / this.px, t: 0, life: 0.5 + k * 0.45, k });
    if (this.waves.length > 6) this.waves.shift();
    this.wake(1200);
  }

  private look() {
    const { px, W, H } = this;
    this.lamps = [];
    for (const el of document.querySelectorAll<HTMLElement>("#root [data-light], #root .outline-hot")) {
      const b = el.getBoundingClientRect();
      if (!b.width || b.bottom < 0 || b.top > H * px || b.right < 0 || b.left > W * px) continue;
      const soft = el.dataset.light === "soft";
      this.lamps.push({ x0: b.left / px, y0: b.top / px, x1: b.right / px, y1: b.bottom / px, r: soft ? 10 : 17, i: soft ? 0.8 : 1, tint: el.dataset.light?.startsWith("--") ? tints(el.dataset.light) : undefined });
      if (this.lamps.length >= 14) break;
    }
  }

  private lamp(l: Lamp, n: number) {
    const { W, H, buf, relief } = this, fl = l.i * (0.88 + 0.24 * noise(this.t * 4, n * 7)), r = l.r;
    for (let y = Math.max(0, Math.floor(l.y0 - r)); y < Math.min(H, l.y1 + r); y++) for (let x = Math.max(0, Math.floor(l.x0 - r)); x < Math.min(W, l.x1 + r); x++) {
      const dx = x < l.x0 ? l.x0 - x : x > l.x1 ? l.x1 - x : 0, dy = y < l.y0 ? l.y0 - y : y > l.y1 ? l.y1 - y : 0;
      const d = Math.hypot(dx, dy);
      if (d >= r) continue;
      const o = y * W + x, k = 1 - d / r, face = d ? (relief[o * 3] * dx + relief[o * 3 + 1] * dy) / d : 0;
      this.heat(o, x, y, k * k * fl * (0.55 + face * 0.55 + relief[o * 3 + 2] * 0.45), l.tint);
    }
  }
  /** Warm light on one stone, in three flat tones. */
  private heat(o: number, x: number, y: number, v: number, tint?: [number, number]) {
    const q = v + dither(x, y) * 0.34;
    if (tint) return void (q > 0.5 ? (this.buf[o] = tint[0]) : q > 0.2 && (this.buf[o] = tint[1]));
    if (q > 0.92) this.buf[o] = 7;
    else if (q > 0.38) this.buf[o] = 6;
    else if (q > 0.16 && this.buf[o] < 2) this.buf[o] = 2;
  }

  protected draw(dt: number) {
    const { W, H, t, buf, relief } = this;
    buf.set(this.ground);
    // Moonlight through moving clouds, from the top right corner.
    const reach = H * 0.62;
    for (let y = 0; y < reach; y++) for (let x = 0; x < W; x++) {
      const beam = Math.abs(x - (W * 0.86 - y * 0.55)) / (W * 0.16 + y * 0.3);
      if (beam > 1) continue;
      const o = y * W + x, v = (1 - beam) * (1 - y / reach) * (0.35 + 0.75 * noise(x * 0.02 + t * 0.07, y * 0.02)) * (0.55 + relief[o * 3] * 0.3 - relief[o * 3 + 1] * 0.45 + relief[o * 3 + 2] * 0.35);
      if (v > 0.2 + (dither(x, y) + 0.5) * 0.5) buf[o] = LIGHT[buf[o]];
    }
    this.mist(H * 0.8, H * 0.24, 4, 0.36);
    if (this.tick++ % 2 === 0) this.look();
    this.lamps.forEach((l, i) => {
      this.lamp(l, i);
      if (!l.tint && Math.random() < (l.r > 12 ? 0.16 : 0.05)) this.ember(rnd(l.x0, l.x1), l.y0);
    });
    for (const w of this.waves) this.ring(w, dt);
    this.waves = this.waves.filter((w) => w.t < w.life);
    this.fireflies(dt);
    this.drawParts();
  }

  private ember(x: number, y: number) {
    if (this.parts.length < 60) this.add({ x, y, vx: rnd(-3, 3), vy: rnd(-20, -8), life: rnd(0.8, 2), c: [8, 8, 7, 6], sway: rnd(1, 6) });
  }
  private ring(w: Wave, dt: number) {
    w.t += dt;
    const { W, H } = this, q = w.t / w.life, R = (14 + 62 * w.k) * (1 - (1 - q) ** 2), th = 5 + 9 * w.k;
    for (let y = Math.max(0, Math.floor(w.y - R - th)); y < Math.min(H, w.y + R + th); y++) for (let x = Math.max(0, Math.floor(w.x - R - th)); x < Math.min(W, w.x + R + th); x++) {
      const e = Math.abs(Math.hypot(x - w.x, y - w.y) - R) / th;
      if (e < 1) this.heat(y * W + x, x, y, (1 - e) * (1 - q) * (0.7 + w.k * 0.4));
    }
  }
  private fireflies(dt: number) {
    const { W, H, t } = this;
    for (const f of this.flies) {
      f.x = (f.x + (noise(t * 0.3, f.a) - 0.5) * 16 * dt * f.s + W) % W;
      f.y = (f.y + (noise(t * 0.3 + 40, f.a) - 0.5) * 14 * dt * f.s + H) % H;
      const v = Math.sin(t * f.s * 1.5 + f.a);
      if (v < 0.1) continue;
      const x = f.x | 0, y = f.y | 0;
      if (v > 0.6) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.put(x + a, y + b, 6);
      this.put(x, y, v > 0.6 ? 8 : 7);
    }
  }
}
