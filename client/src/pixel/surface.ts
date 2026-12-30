// Low-resolution drawing. A Surface is a buffer of palette indices; a Stage is a
// Surface shown in a canvas, scaled up by whole pixels and animated.

import { clamp, hash, noise, rnd } from "./math";
import { CLEAR, LUT, onPalette } from "./palette";

/** Ordered 4x4 dithering, centred on 0. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
export const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

/** One step darker / lighter for each palette index. */
export const DARK = [0, 0, 1, 2, 3, 4, 1, 6, 7];
export const LIGHT = [1, 2, 3, 4, 5, 5, 7, 8, 5];

/** Where the moonlight comes from. */
export const MOON = { x: 0.55, y: -0.62, z: 0.56 };

export interface Light {
  x: number;
  y: number;
  z?: number;
  /** Reach, in pixels. */
  r: number;
  /** Intensity. */
  i: number;
}

/** Cold light `c` and warm light `w` (0 to 1) to a palette index. */
export function tone(c: number, w: number, b: number) {
  if (w > 0.1 && w > c * 0.5) {
    const k = w * 4.1 + b * 0.5;
    if (k > 0.55) return k < 1.45 ? 6 : k < 2.55 ? 7 : k < 3.7 ? 8 : 5;
  }
  const k = c * 5 + b * 0.52;
  return k < 0.5 ? 0 : k < 1.5 ? 1 : k < 2.5 ? 2 : k < 3.5 ? 3 : k < 4.5 ? 4 : 5;
}

/** Warm light received by a point of normal (nx, ny, nz). */
export function warm(L: Light | null, x: number, y: number, nx: number, ny: number, nz: number) {
  if (!L || L.i <= 0) return 0;
  const dx = L.x - x, dy = L.y - y, dz = L.z ?? 14, d2 = dx * dx + dy * dy + dz * dz;
  const n = (nx * dx + ny * dy + nz * dz) / Math.sqrt(d2);
  return n <= 0 ? 0 : (L.i * n) / (1 + d2 / (L.r * L.r));
}

export class Surface {
  W = 0;
  H = 0;
  buf = new Uint8Array(0);

  size(W: number, H: number) {
    this.W = W;
    this.H = H;
    this.buf = new Uint8Array(W * H);
  }
  put(x: number, y: number, i: number) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x >= 0 && y >= 0 && x < this.W && y < this.H) this.buf[y * this.W + x] = i;
  }
  /** Swap the index already there, e.g. to darken it. */
  map(x: number, y: number, m: number[]) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    const i = y * this.W + x;
    this.buf[i] = m[this.buf[i]] ?? this.buf[i];
  }
  rect(x: number, y: number, w: number, h: number, i: number) {
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) this.put(x + a, y + b, i);
  }
  shadow(cx: number, cy: number, rx: number, ry: number) {
    rx = Math.round(rx);
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x / rx) ** 2 + (y / ry) ** 2 <= 1) this.map(cx + x, cy + y, DARK);
  }
  /** Copy the buffer into an ImageData of the same size. */
  blit(out: Uint32Array) {
    for (let i = 0; i < out.length; i++) out[i] = LUT[this.buf[i]];
  }
}
LUT[CLEAR] = 0;

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  t: number;
  life: number;
  /** Colours over its life. */
  c: number[];
  s: number;
  drag?: number;
  sway?: number;
  floor?: number;
  smoke?: boolean;
  star?: boolean;
}

export const calm = matchMedia("(prefers-reduced-motion: reduce)");

export abstract class Stage extends Surface {
  fps = 30;
  /** CSS pixels per drawn pixel (snapped to the screen's own pixels). */
  px = 2;
  t = 0;
  parts: Particle[] = [];
  shake = 0;
  flash = 0;
  freeze = 0;
  mx = -99;
  my = -99;
  private cx: CanvasRenderingContext2D;
  private img: ImageData | null = null;
  private out = new Uint32Array(0);
  private visible = false;
  private acc = 0;
  private awakeUntil = 0;
  private once = true;
  private undo: (() => void)[] = [];

  constructor(protected cv: HTMLCanvasElement) {
    super();
    this.cx = cv.getContext("2d")!;
  }

  /** Wanted CSS size of one drawn pixel for a stage this big. */
  protected scale(width: number, _height: number) {
    return width < 620 ? 2 : width < 1200 ? 3 : Math.round(width / 440);
  }
  protected layout() {}
  protected abstract draw(dt: number): void;
  protected press() {}

  /** Call once the subclass is ready. */
  start() {
    const box = this.cv.parentElement!;
    const ro = new ResizeObserver(() => this.fit());
    ro.observe(box);
    const io = new IntersectionObserver((e) => {
      this.visible = e[0].isIntersecting;
      if (this.visible) this.wake();
    });
    io.observe(this.cv);
    const at = (e: PointerEvent) => {
      const r = this.cv.getBoundingClientRect();
      this.mx = ((e.clientX - r.left) / r.width) * this.W;
      this.my = ((e.clientY - r.top) / r.height) * this.H;
      this.wake();
    };
    const leave = () => (this.mx = this.my = -99);
    const down = (e: PointerEvent) => {
      at(e);
      this.press();
      if (e.pointerType !== "mouse") setTimeout(leave, 900);
    };
    this.cv.addEventListener("pointermove", at);
    this.cv.addEventListener("pointerleave", leave);
    this.cv.addEventListener("pointerdown", down);
    this.undo = [() => ro.disconnect(), () => io.disconnect(), onPalette(() => this.wake(900)),
      () => this.cv.removeEventListener("pointermove", at), () => this.cv.removeEventListener("pointerleave", leave), () => this.cv.removeEventListener("pointerdown", down)];
    this.fit();
    STAGES.add(this);
    kick();
    return this;
  }
  stop() {
    this.undo.forEach((f) => f());
    STAGES.delete(this);
  }
  /** With reduced motion a stage only runs for a moment after something changed. */
  wake(ms = 2500) {
    this.awakeUntil = Math.max(this.awakeUntil, performance.now() + ms);
  }
  private fit() {
    const box = this.cv.parentElement!, w = box.clientWidth, h = box.clientHeight;
    if (w < 8 || h < 8) return;
    const d = devicePixelRatio || 1, px = Math.max(1, Math.round(this.scale(w, h) * d)) / d;
    const W = Math.ceil(w / px), H = Math.ceil(h / px);
    if (W === this.W && H === this.H && px === this.px && this.img) return;
    this.px = px;
    this.size(W, H);
    this.cv.width = W;
    this.cv.height = H;
    this.cv.style.width = `${W * px}px`;
    this.cv.style.height = `${H * px}px`;
    this.img = this.cx.createImageData(W, H);
    this.out = new Uint32Array(this.img.data.buffer);
    this.layout();
    this.once = true;
    this.wake();
  }

  add(p: Partial<Particle> & { x: number; y: number }) {
    if (this.parts.length < 600) this.parts.push({ vx: 0, vy: 0, g: 0, t: 0, life: 1, c: [5], s: 1, ...p });
  }
  /** Dust kicked up by something landing. */
  dust(x: number, y: number, spread: number, n: number) {
    for (let i = 0; i < n; i++) this.add({ x: x + rnd(-spread, spread), y: y - 1, vx: rnd(-38, 38), vy: rnd(-26, -4), g: 70, life: rnd(0.25, 0.6), c: [3, 2, 1] });
  }
  sparks(x: number, y: number, n: number, up = 60) {
    for (let i = 0; i < n; i++) this.add({ x: x + rnd(-5, 5), y, vx: rnd(-34, 34), vy: rnd(-up, -up * 0.3), g: 40, life: rnd(0.4, 0.9), star: i % 4 === 0, c: [5, 8, 7, 6] });
  }
  private stepParts(dt: number) {
    for (const p of this.parts) {
      p.t += dt;
      if (p.t < 0) continue;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.drag) {
        p.vx *= 1 - p.drag * dt;
        p.vy *= 1 - p.drag * dt;
      }
      if (p.sway) p.x += Math.sin(p.t * 5 + p.sway) * dt * 9;
      if (p.floor && p.y > p.floor && p.vy > 0) {
        p.y = p.floor;
        p.vy *= -0.42;
        p.vx *= 0.6;
        if (Math.abs(p.vy) < 12) p.vy = p.vx = p.g = 0;
      }
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
  }
  drawParts() {
    for (const p of this.parts) {
      if (p.t < 0) continue;
      const k = p.t / p.life, c = p.c[Math.min(p.c.length - 1, (k * p.c.length) | 0)];
      if (p.smoke) {
        const r = p.s * (0.5 + k * 1.1);
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
          const q = (x * x + y * y) / (r * r);
          if (q < 1 && dither(p.x + x, p.y + y) + 0.5 > k * 1.15 + q * 0.25) this.put(p.x + x, p.y + y, y < -r * 0.2 && x < r * 0.3 ? LIGHT[c] : c);
        }
      } else if (p.star) {
        this.put(p.x, p.y, c);
        if (k < 0.7) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.put(p.x + a, p.y + b, c);
      } else {
        const s = p.s > 1 && k > 0.6 ? p.s - 1 : p.s;
        for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) this.put(p.x + a, p.y + b, a === 0 && b === 0 && s > 1 ? LIGHT[c] ?? c : c);
      }
    }
  }

  /** Flame: rising noise cut into five flat tones. */
  flame(x0: number, y0: number, w: number, h: number, power = 1) {
    const t = this.t;
    for (let py = 0; py < h; py++) for (let px = -w; px <= w; px++) {
      const ny = py / h, X = px + Math.sin(t * 2.7 + ny * 4) * ny * w * 0.16;
      const n = noise(X * 0.2 + 40, py * 0.13 - t * 7.5) + 0.55 * noise(X * 0.42, py * 0.26 - t * 12);
      const r = Math.abs(X) / (w * (0.32 + 0.68 * Math.sin(Math.min(1, ny * 1.5 + 0.35) * Math.PI * 0.62)) * (1 - ny * 0.62));
      const v = (1.12 - r * 0.95 - ny * 0.95) * power + (n - 0.78) * 0.85;
      if (v > 0.1) this.put(x0 + px, y0 - py, v > 0.74 ? 5 : v > 0.46 ? 8 : v > 0.22 ? 7 : 6);
    }
  }
  /** Fire on three logs, with embers. */
  campfire(x: number, y: number, h: number) {
    this.shadow(x, y + 1, h * 0.36, 3);
    this.flame(x, y - 1, Math.round(h * 0.4), Math.round(h));
    for (const [dx, dy, a] of [[-4.5, 0, -0.18], [4, 0, 0.2], [0, 2, 0.02]])
      for (let i = -8; i <= 8; i++) for (let j = -2; j <= 2; j++)
        this.put(x + dx + i, y + dy + j + i * a, j === 2 || Math.abs(i) === 8 ? 0 : j === -2 ? (hash(i, dx) > 0.5 ? 7 : 6) : hash(i, j + dx) > 0.75 ? 6 : 1);
    if (Math.random() < 0.4) this.add({ x: x + rnd(-5, 5), y: y - h * 0.6, vx: rnd(-5, 5), vy: rnd(-46, -20), life: rnd(0.7, 1.9), c: [5, 8, 7, 7, 6], sway: rnd(1, 6) });
  }
  fireLight(x: number, y: number, r: number, i: number): Light {
    return { x: x + noise(this.t * 5) * 3 - 1.5, y: y - 9, z: 13, r, i: i * (0.86 + 0.28 * noise(this.t * 7, 3)) };
  }
  /** Low fog that lightens what is behind it. */
  mist(y0: number, h: number, speed = 5, k = 0.42) {
    for (let y = y0 | 0; y < y0 + h; y++) {
      const e = 1 - Math.abs(((y - y0) / h) * 2 - 1);
      for (let x = 0; x < this.W; x++) {
        const v = (noise(x * 0.021 - this.t * 0.02 * speed, y * 0.09 + 4) * 0.62 + noise(x * 0.05 - this.t * 0.03 * speed, y * 0.2) * 0.38) * (0.5 + e * 0.75);
        if (v > 1 - k && v - (1 - k) > (dither(x, y) + 0.5) * 0.36) this.map(x, y, LIGHT);
      }
    }
  }

  private present() {
    const { W, H, buf, out } = this, inv = this.flash > 0;
    const s = this.shake > 0.4 ? this.shake : 0, sx = Math.round(rnd(-s, s)), sy = Math.round(rnd(-s, s));
    for (let y = 0; y < H; y++) {
      const yy = clamp(y + sy, 0, H - 1) * W;
      for (let x = 0; x < W; x++) {
        let i = buf[yy + (s ? clamp(x + sx, 0, W - 1) : x)];
        if (inv) i = i > 3 ? 0 : 5;
        out[y * W + x] = LUT[i];
      }
    }
    if (this.img) this.cx.putImageData(this.img, 0, 0);
  }
  frame(now: number, dt: number) {
    if (!this.visible || !this.img || (calm.matches && now > this.awakeUntil && !this.once)) return;
    this.acc += dt;
    if (this.acc < 1 / this.fps - 0.004 && !this.once) return;
    const d = Math.min(this.acc, 0.066);
    this.acc = 0;
    this.once = false;
    if (calm.matches) this.flash = this.freeze = this.shake = 0;
    if (this.freeze > 0) {
      this.freeze -= d;
      if (this.flash > 0 && (this.flash -= d) <= 0) this.present();
      return;
    }
    if (this.flash > 0) this.flash -= d;
    this.t += d;
    this.shake = Math.max(0, this.shake - this.shake * 5 * d - d * 1.5);
    this.stepParts(d);
    this.draw(d);
    this.present();
  }
}

/* One loop for every stage; it sleeps when there is none. */
const STAGES = new Set<Stage>();
let running = false;
function kick() {
  if (running) return;
  running = true;
  let last = performance.now();
  requestAnimationFrame(function loop(now) {
    if (!STAGES.size) return void (running = false);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (const s of STAGES) s.frame(now, dt);
    requestAnimationFrame(loop);
  });
}

