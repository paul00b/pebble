import type { SpiritId } from "@shared";
import { CLEAR } from "../palette";
import { playSound } from "@/lib/sound";
import { serverNow } from "@/lib/useClock";
import { clamp, ease, fbm, hash, lerp, noise, rnd } from "../math";
import { Spirit } from "../spirits";
import { MOON, Stage, calm, dither, tone, warm, type Light } from "../surface";
import { ring } from "./camp";

export interface BombSeat {
  id: string;
  spirit: SpiritId;
  tint: number;
  out: boolean;
}
export interface BombState {
  /** In turn order, you first: you always sit at the bottom. */
  seats: BombSeat[];
  current: string;
  /** Is the current player the one looking at this screen? */
  mine: boolean;
  fuseStart: number;
  deadline: number;
}

/** The size of a drawn pixel, for a stage this big (CSS pixels). */
export const bombScale = (w: number, h: number) => (h > 520 && w > 700 ? 3 : 2);

/** No room for everybody in a circle: only the bomb and whoever holds it. */
export const compact = (seats: number, h: number) => h < (seats > 4 ? 330 : 236);

/** Everyone in a circle, in fractions of the stage. Shared with the DOM labels. */
export function circle(n: number, w: number, h: number) {
  const px = bombScale(w, h), top = 35 * px, bottom = h - 48, cy = (top + bottom) / 2, ry = (bottom - top) / 2, rx = Math.min(w / 2 - 46, h * 0.85, 360);
  return Array.from({ length: n }, (_, i) => {
    const a = Math.PI / 2 + (i / n) * Math.PI * 2;
    return { x: 0.5 + (Math.cos(a) * rx) / w, y: (cy + Math.sin(a) * ry) / h };
  });
}

interface Path {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  d: number;
  h: number;
}

/** The bomb is the clock: the fuse shortens, then she wakes up and gets angry. */
export class BombScene extends Stage {
  private s: BombState | null = null;
  private sp = new Map<string, Spirit>();
  private tints = new Map<string, BombSeat>();
  private floor = new Float32Array(0);
  private b = { x: 0, y: 0, z: 0, sq: 0, vsq: 0, path: null as Path | null };
  private cx0 = 0;
  private cy0 = 0;
  /** Seconds left without a bomb, after an explosion. */
  private gone = 0;
  private blast: { x: number; y: number; t: number } | null = null;
  private pulse = 0;
  private beat = 0;
  private small = false;

  protected scale(w: number, h: number) {
    return bombScale(w, h);
  }
  protected layout() {
    const { W, H } = this;
    this.small = compact(this.s?.seats.length ?? 0, H * this.px);
    this.cx0 = W / 2;
    this.cy0 = this.small ? H - 8 : (31 + H - 48 / this.px) / 2 + 9;
    this.floor = new Float32Array(W * H * 2);
    const rx = Math.min(W * 0.6, H * 1.05), ry = H * (this.small ? 0.4 : 0.5);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++) { // a cracked stone disc in the dark
      const u = (x - W / 2) / rx, v = (y - this.cy0 + 2) / ry, q = u * u + v * v;
      let c = 0.2;
      if (q < 1) {
        const crack = Math.abs(noise(x * 0.07 + 30, y * 0.12) - 0.5) < 0.016;
        c = 0.12 + (fbm(x * 0.09, y * 0.16) - 0.5) * 0.16 - (crack ? 0.08 : 0) + (1 - q) * 0.05;
        if (Math.abs(Math.hypot((x - W / 2) / 44, (y - this.cy0 + 2) / 15) - 1) < 0.045) c += 0.13;
      } else if (q > 1.02) c = -1; // the ground of the whole screen shows around it
      this.floor[i++] = c;
      this.floor[i++] = q < 1 ? 1 : 0.12;
    }
    this.place();
    this.aim(true);
  }

  sync(s: BombState) {
    const before = this.s;
    this.s = s;
    if (this.W && compact(s.seats.length, this.H * this.px) !== this.small) this.layout();
    this.place();
    if (!before) this.aim(true);
    else if (before.current !== s.current && this.gone <= 0) this.aim(false);
    this.wake(4000);
  }
  private place() {
    if (!this.s || !this.W) return;
    const { W, H, s } = this, at = circle(s.seats.length, W * this.px, H * this.px), k = s.seats.length > 10 ? 0.8 : 1;
    s.seats.forEach((p, i) => {
      this.tints.set(p.id, p);
      let q = this.sp.get(p.id);
      if (!q || q.id !== p.spirit) this.sp.set(p.id, (q = new Spirit(p.spirit, 0, 0, k)));
      q.k = k;
      q.x = Math.round(at[i].x * W);
      q.y = Math.round(at[i].y * H);
      q.soot = p.out ? 0.9 : Math.min(q.soot, 0.5);
      if (this.small) {
        q.x = Math.round(W / 2 - 44);
        q.y = H - 6;
      }
    });
    for (const id of this.sp.keys()) if (!s.seats.some((p) => p.id === id)) this.sp.delete(id);
  }
  private who() {
    return this.s ? this.sp.get(this.s.current) : undefined;
  }
  /** Send the bomb to whoever's turn it is. */
  private aim(now: boolean) {
    const p = this.who(), b = this.b;
    if (!p) return;
    const x = this.small ? this.cx0 + 8 : lerp(this.cx0, p.x, 0.34), y = this.small ? this.H - 6 : lerp(this.cy0, p.y, 0.24);
    if (now) {
      b.x = x;
      b.y = y;
      b.path = null;
      b.z = 0;
    } else b.path = { x0: b.x, y0: b.y, x1: x, y1: y, t: 0, d: 0.42, h: this.small ? 16 : 44 };
  }

  /** Their word was accepted: it flies apart in letters. */
  passed(id: string, word: string) {
    const p = this.sp.get(id);
    if (!p) return;
    p.hop(72);
    p.feel("joie", 0.9);
    for (let i = 0; i < word.length * 2; i++) this.add({ x: p.x + rnd(-12, 12), y: p.y - 26, vx: rnd(-46, 46), vy: rnd(-70, -36), g: 90, life: rnd(0.6, 1), c: [5, 8, 7], s: 2 });
  }
  refused(id: string) {
    const p = this.sp.get(id);
    p?.feel("colere", 0.8);
    p?.hop(28);
    this.shake = Math.max(this.shake, 1.6);
  }
  boom(id: string) {
    const p = this.sp.get(id), b = this.b;
    this.gone = 1.5;
    b.path = null;
    this.shake = 11;
    if (!calm.matches) this.flash = this.freeze = 0.085;
    this.blast = { x: b.x, y: b.y - 12, t: 0 };
    for (let i = 0; i < 95; i++) {
      const a = rnd(6.28), v = rnd(30, 230);
      this.add({ x: b.x, y: b.y - 12, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 30, g: 190, life: rnd(0.4, 1.4), c: [5, 5, 8, 8, 7, 7, 6], s: Math.random() < 0.35 ? 2 : 1, drag: 1.6 });
    }
    for (let i = 0; i < 14; i++) this.add({ x: b.x, y: b.y - 12, vx: rnd(-130, 130), vy: -rnd(70, 180), g: 420, floor: b.y + rnd(-4, 26), life: rnd(1.4, 2.4), c: [2, 1, 1], s: 3 });
    for (let i = 0; i < 20; i++) this.add({ x: b.x + rnd(-10, 10), y: b.y - 12, vx: rnd(-62, 62), vy: rnd(-64, 16), t: -rnd(0, 0.16), life: rnd(0.8, 1.9), c: [8, 7, 6, 3, 2, 2], s: rnd(7, 15), smoke: true, drag: 2.2 });
    if (p) {
      p.soot = 1;
      p.feel("peur", 2);
      p.vz = 190;
      p.z = 1;
      p.spin = true;
    }
    for (const q of this.sp.values()) if (q !== p) {
      q.hop(rnd(60, 100));
      q.feel("peur", 1.1);
    }
    this.wake(5000);
  }
  protected press() {
    const p = [...this.sp.values()].find((q) => q.hit(this.mx, this.my) && (!this.small || q === this.who()));
    if (!p) return;
    p.hop(80);
    playSound("spirit", { n: p.note });
  }

  /** 0 when just lit, 1 when it blows. */
  private burnt() {
    const s = this.s!;
    return clamp((serverNow() - s.fuseStart) / Math.max(1, s.deadline - s.fuseStart));
  }

  protected draw(dt: number) {
    const { W, H, t, b, s } = this;
    if (!s) return void this.buf.fill(CLEAR);
    const f = this.burnt(), cur = this.who();
    if (this.gone > 0) {
      this.gone -= dt;
      if (this.gone <= 0) {
        this.aim(true);
        b.path = { x0: b.x, y0: b.y, x1: b.x, y1: b.y, t: 0.25, d: 0.5, h: 220 };
      }
    } else if ((this.beat -= dt) < 0) {
      this.beat = lerp(0.7, 0.13, f);
      this.pulse = 1;
      playSound("tick", { k: f });
    }
    this.pulse = Math.max(0, this.pulse - dt * 5);
    if (b.path) {
      const p = b.path;
      p.t += dt;
      const k = Math.min(1, p.t / p.d);
      b.x = lerp(p.x0, p.x1, k);
      b.y = lerp(p.y0, p.y1, k);
      b.z = Math.sin(k * Math.PI) * p.h;
      if (k >= 1) {
        b.path = null;
        b.z = 0;
        b.sq = 0.34;
        b.vsq = 0;
        playSound("land", { k: 0.9 });
        this.shake = 1.8;
        cur?.hop(44);
        cur?.feel(f > 0.5 ? "peur" : "", 1.4);
        this.dust(b.x, b.y, 9, 9);
      }
    }
    b.vsq += (-b.sq * 230 - b.vsq * 11) * dt;
    b.sq += b.vsq * dt;
    if (this.blast && (this.blast.t += dt) > 1.1) this.blast = null;

    const live = this.gone <= 0, tip = this.tip(f), bl = this.blast;
    const L: Light | null = bl ? { x: bl.x, y: bl.y, z: 16, r: 120 * (1 - bl.t / 1.1) + 10, i: 3.2 * (1 - bl.t / 1.1) }
      : live ? { x: tip.x, y: tip.y, z: 15, r: 38 + f * 36 + this.pulse * 7, i: (1.05 + f * 0.75 + this.pulse * 0.22) * (0.88 + 0.24 * noise(t * 14)) } : null;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const c = this.floor[i * 2];
      if (c < 0) {
        const v = tone(0.1, L ? warm(L, x, y, 0, 0, 1) * 0.6 : 0, dither(x, y));
        this.buf[i] = v > 5 ? v : CLEAR;
      } else this.buf[i] = tone(c, L ? warm(L, x, y, 0, 0, 1) * this.floor[i * 2 + 1] * (0.45 + c * 2.6) : 0, dither(x, y));
    }

    let done = false;
    const bomb = () => {
      if (live) this.bomb(f, L, tip);
      done = true;
    };
    for (const [id, p] of [...this.sp].sort((q, r) => q[1].y - r[1].y)) {
      if (this.small && p !== cur) continue;
      const seat = this.tints.get(id)!, hot = p === cur && live;
      if (!done && p.y > b.y) bomb();
      if (seat.out && !p.mood) p.feel("ko", 9);
      p.step(dt, this, live && !seat.out ? { x: b.x, y: b.y - b.z - 12 } : null);
      ring(this, p.x, p.y + 1, p.rx * p.k + 3, seat.out ? 2 : seat.tint);
      if (hot) {
        const r = 19 + this.pulse * 2;
        for (let a = 0; a < 6.28; a += 0.04) if (((a * 5 + t * 3) | 0) % 2) for (let q = 0; q < 2; q++) this.put(p.x + Math.cos(a) * (r + q), p.y + 1 + Math.sin(a) * (r + q) * 0.3, 8);
      }
      p.draw(this, L, t);
      if (hot && !p.z) { // a fat arrow over the head of whoever must play
        const y = Math.round(p.y - p.ry * 2.9 * p.k - 9 + Math.sin(t * 7) * 2);
        for (let i = 0; i < 6; i++) this.rect(p.x - 6 + i, y + i, 12 - i * 2, 1, 8);
        this.rect(p.x - 3, y - 4, 6, 4, 8);
      }
    }
    if (!done) bomb();
    if (bl) {
      const r = 14 + ease(bl.t / 1.1) * 130;
      if (bl.t < 0.55) for (let a = 0; a < 6.28; a += 0.006) for (let q = 0; q < 4 * (1 - bl.t * 1.8); q++) this.put(bl.x + Math.cos(a) * (r - q), bl.y + 8 + Math.sin(a) * (r - q) * 0.62, q === 0 ? 5 : 8);
      if (bl.t < 0.2) for (let y = -34; y < 34; y++) for (let x = -34; x < 34; x++) {
        const d = Math.hypot(x, y) + noise(x * 0.2, y * 0.2 + t * 9) * 12, m = 38 - bl.t * 90;
        if (d < m) this.put(bl.x + x, bl.y + y, d < m * 0.55 ? 5 : d < m * 0.8 ? 8 : 7);
      }
    }
    this.drawParts();
  }

  /** Where the spark is on the fuse. */
  private tip(f: number) {
    const { b } = this, a = 0.15 + (1 - f) * 2.3;
    return { x: b.x + 5 + 12 * (1 - Math.cos(a)) * 0.9, y: b.y - b.z - 27 - Math.sin(a) * 12 - 1 };
  }
  private bomb(f: number, L: Light | null, tip: { x: number; y: number }) {
    const { b, pulse } = this, sh = f > 0.72 ? rnd(-1, 1) * (f - 0.6) * 2.6 : 0, R = 14 + pulse * f * 2;
    const rx = R * (1 + b.sq * 0.7), ry = R * (1 - b.sq), cx = Math.round(b.x + sh), cy = Math.round(b.y - b.z - ry);
    this.shadow(cx, Math.round(b.y), Math.max(4, Math.round(rx * (1 - b.z / 260))), 3);
    for (let q = 0; q <= 1 - f; q += 0.02) {
      const p = this.tip(1 - q);
      this.put(p.x + sh, p.y, hash((q * 40) | 0, 2) > 0.5 ? 5 : 4);
      this.put(p.x + sh + 1, p.y, 3);
    }
    for (let y = -Math.ceil(ry) - 1; y <= ry + 1; y++) for (let x = -Math.ceil(rx) - 1; x <= rx + 1; x++) {
      const u = x / rx, v = y / ry, r = u * u + v * v, X = cx + x, Y = cy + y;
      if (r > 1) {
        if (r < 1.16) this.put(X, Y, 0);
        continue;
      }
      const nz = Math.sqrt(1 - r), w = warm(L, X, Y, u, v, nz), spec = Math.max(0, u * -0.48 + v * -0.62 + nz * 0.62) ** 16;
      const vein = Math.min(Math.abs(u - 0.42 * Math.sin(v * 4 + 1) - 0.35), Math.abs(v - 0.3 * Math.sin(u * 5) - 0.42));
      if (f > 0.45 && vein < (f - 0.42) * 0.17 * (1 + pulse * 0.6)) {
        this.put(X, Y, vein < (f - 0.6) * 0.09 ? 5 : f > 0.75 ? 8 : 7);
        continue;
      }
      this.put(X, Y, spec > 0.55 ? 5 : tone(0.13 + 0.2 * Math.max(0, u * MOON.x + v * MOON.y + nz * MOON.z) + spec * 0.6 + (nz < 0.4 && u < -0.5 ? 0.2 : 0), Math.max(w * 0.42, pulse * f * 0.42), dither(X, Y)));
    }
    this.rect(cx + 2, cy - ry - 3, 7, 5, 2);
    this.rect(cx + 2, cy - ry - 3, 7, 1, 4);
    this.rect(cx + 8, cy - ry - 2, 1, 4, 0);
    const ey = cy + 1; // she sleeps, wakes up, then gets furious
    for (const d of [-1, 1]) {
      const ex = cx + d * 5;
      if (f < 0.35) {
        this.rect(ex - 2, ey + 1, 4, 1, 4);
        continue;
      }
      const h = f > 0.7 ? 5 : 3, top = ey - (h >> 1);
      this.rect(ex - 2, top, 4, h, 5);
      this.rect(ex - (f > 0.7 ? 0 : 1), top + 1, 2, 2, 0);
      if (f > 0.7) for (let a = 0; a < 5; a++) this.put(ex - 2 + a - (d > 0 ? 1 : 0), ey - 3 + (d < 0 ? (a > 2 ? 1 : 0) : a < 2 ? 1 : 0), 0);
    }
    if (f > 0.7) for (let a = -3; a <= 3; a++) this.put(cx + a, ey + 5 - (a & 1), 5);
    else this.rect(cx - 1, ey + 4, 2, 1, f < 0.35 ? 3 : 5);
    const T = Math.random() < 0.5 ? 1 : 0;
    this.put(tip.x + sh, tip.y, 5);
    for (const [a, c] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) this.put(tip.x + sh + a * (1 + T), tip.y + c * (1 + T), T ? 8 : 5);
    if (Math.random() < 0.55 + f * 0.4) this.add({ x: tip.x, y: tip.y, vx: rnd(-40, 40), vy: rnd(-55, 12), g: 120, life: rnd(0.2, 0.6), c: [5, 8, 7, 6] });
  }
}
