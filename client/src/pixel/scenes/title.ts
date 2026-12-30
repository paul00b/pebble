import { SPIRITS } from "@shared";
import { playSound } from "@/lib/sound";
import { clamp, rnd } from "../math";
import { Night, reeds } from "../night";
import { Spirit } from "../spirits";
import { drawLetter, stoneLetter, type Letter } from "../stone";
import { DARK, Stage, calm, dither } from "../surface";

interface Falling {
  m: Letter;
  x: number;
  y: number;
  z: number;
  v: number;
  wait: number;
  i: number;
}

/** Home: PEBBLE falls from the sky, letter by letter, by the fire. */
export class TitleScene extends Stage {
  private night!: Night;
  private letters: Falling[] = [];
  private spirits: Spirit[] = [];
  private nook!: Spirit;
  private lh = 40;
  private fx = 0;
  private fy = 0;
  private gust = 0;
  /** Already seen this session: the letters are in place. */
  private static played = false;

  protected scale(w: number, h: number) {
    return w < 620 ? 2 : Math.max(2, Math.round(Math.min(w / 460, h / 230)));
  }
  protected layout() {
    const { W, H } = this, small = W < 260, wide = W / H > 2;
    const base = Math.round(H * (small ? 0.62 : 0.68)), lh = (this.lh = Math.round(Math.min((W * 0.93) / 5.95, H * (small ? 0.26 : 0.24))));
    this.night = new Night(this, {
      hor: H * (small ? 0.46 : 0.52), base, trail: small ? 2 : 5,
      moon: { x: W * (small ? 0.76 : 0.79), y: H * (small ? 0.19 : 0.2), r: Math.round(Math.min(W, H) * 0.085) + 2 },
      pines: small ? [[5, 74, H * 0.49], [17, 46, H * 0.48], [W - 4, 66, H * 0.49]]
        : [[8, 92, H * 0.55], [27, 64, H * 0.54], [43, 40, H * 0.535], [W - 6, 84, H * 0.55], [W - 24, 52, H * 0.54], [W - 39, 34, H * 0.535], [60, 24, H * 0.53]],
    });
    const stones = [..."PEBBLE"].map((c, i) => stoneLetter(c, lh, i + 1)), settled = TitleScene.played || calm.matches;
    let x = (W - stones.reduce((a, m) => a + m.adv, 0)) / 2 + lh * 0.18;
    this.letters = stones.map((m, i) => {
      const l = { m, x, y: base + 5 - lh + (i % 2), z: settled ? 0 : H * 1.1, v: 0, wait: settled ? 0 : 0.25 + i * 0.15, i };
      x += m.adv;
      return l;
    });
    TitleScene.played = true;
    this.fx = Math.round(W / 2);
    this.fy = Math.round(H * (small ? 0.86 : 0.9));
    const seats = small ? [[-0.4, 0.8], [-0.21, 0.93], [0.21, 0.93], [0.4, 0.8], [-0.42, 0.97], [0.42, 0.97]]
      : [[-0.4, 0.86], [-0.285, 0.935], [-0.165, 0.865], [0.165, 0.865], [0.285, 0.935], [0.4, 0.86], [-0.1, 0.985], ...(wide ? [[0.09, 0.985], [-0.34, 0.985], [0.345, 0.985]] : [])];
    const who = [1, 2, 6, 3, 4, 7, 5, 11, 13, 10];
    this.spirits = seats.map(([a, b], i) => new Spirit(SPIRITS[who[i]], W * (0.5 + a), H * b, small ? 0.92 : 1));
    const L = this.letters[4];
    this.nook = new Spirit("pousse", L.x + lh * 0.38, L.y + lh * 0.82, clamp(lh / 60, 0.5, 1));
    this.spirits.push(this.nook);
    this.spirits.sort((a, b) => a.y - b.y);
  }

  protected press() {
    const p = this.spirits.find((q) => q.hit(this.mx, this.my));
    if (p) {
      p.hop(95);
      p.feel("joie");
      this.sparks(p.x, p.y - p.ry * 2, 7);
      return playSound("spirit", { n: p.note, pan: (p.x / this.W) * 1.4 - 0.7 });
    }
    const l = this.letters.find((q) => this.mx > q.x - 4 && this.mx < q.x + q.m.adv - 4 && this.my > q.y - 6 && this.my < q.y + this.lh + 4);
    if (l && l.z <= 0) {
      l.v = 95;
      l.z = 0.1;
      playSound("type", { n: l.i });
    } else if (Math.hypot(this.mx - this.fx, this.my - this.fy + 14) < 24) {
      this.gust = 1;
      playSound("right");
      for (let i = 0; i < 26; i++) this.add({ x: this.fx + rnd(-7, 7), y: this.fy - 8, vx: rnd(-24, 24), vy: rnd(-110, -40), life: rnd(0.7, 1.6), c: [5, 8, 8, 7, 6], sway: rnd(1, 6), drag: 1 });
    }
  }

  protected draw(dt: number) {
    const { W, H, t } = this;
    this.gust = Math.max(0, this.gust - dt * 1.6);
    const P = 1 + this.gust * 0.6, L = this.fireLight(this.fx, this.fy, H * 0.3 * (0.9 + P * 0.1), 1.45 * P);
    this.night.draw(L);
    this.mist(this.night.hor - 5, 17);
    for (const l of this.letters) this.letter(l, dt, L);
    this.mist(this.night.base - 3, 10, -7, 0.3);
    if (this.letters.every((l) => l.wait <= 0 && l.z <= 0) && Math.random() < 0.006) {
      const p = this.spirits[(Math.random() * this.spirits.length) | 0];
      p.hop(48);
      if (Math.random() < 0.5) p.feel("joie", 0.9);
    }
    const look = this.my > 0 ? { x: this.mx, y: this.my } : { x: this.fx, y: this.fy - 16 };
    let lit = false;
    const fire = () => {
      this.campfire(this.fx, this.fy, H * (W > 260 ? 0.2 : 0.17) * P);
      lit = true;
    };
    for (const p of this.spirits) {
      if (!lit && p.y > this.fy + 2) fire();
      p.step(dt, this, look);
      if (p === this.nook) {
        const l = this.letters[4], z = p.z;
        if (l.wait > 0) continue;
        p.z += l.z;
        p.draw(this, L, t);
        p.z = z;
      } else p.draw(this, L, t);
    }
    if (!lit) fire();
    this.drawParts();
    reeds(this, -2, W < 260 ? 3 : 8, H * 0.2, 1);
    reeds(this, W + 1, W < 260 ? 3 : 7, H * 0.23, -1);
    if (Math.random() < 0.05 && this.parts.length < 60) this.add({ x: rnd(W), y: rnd(H * 0.6, H * 0.9), vx: rnd(-5, 5), vy: rnd(-5, 1), life: rnd(2, 4), c: [6, 8, 6, 8, 8, 6], sway: rnd(1, 9) });
  }

  private letter(l: Falling, dt: number, L: ReturnType<Stage["fireLight"]>) {
    if (l.wait > 0 && (l.wait -= dt) > 0) return;
    if (l.z > 0) {
      l.v -= 620 * dt;
      l.z += l.v * dt;
      if (l.z <= 0) {
        const f = -l.v;
        l.z = f > 90 ? 0.1 : 0;
        l.v = f > 90 ? f * 0.17 : 0;
        this.shake = Math.max(this.shake, f / 130);
        playSound("land", { k: clamp(f / 260, 0.7, 1.5), pan: l.x / this.W - 0.4 });
        this.dust(l.x + l.m.w * 0.4, l.y + this.lh, l.m.w * 0.4, Math.round(clamp(f / 14, 4, 22)));
        if (f > 200) for (const p of this.spirits) if (Math.abs(p.x - l.x) < 60) {
          p.hop(38);
          if (p !== this.nook) p.feel("peur", 0.5);
        }
      }
    }
    for (let a = 0; a < l.m.w - 6; a++) {
      const X = l.x - 2 + a;
      if (dither(a, 0) + 0.5 < clamp(1 - l.z / 70)) this.map(X, l.y + this.lh + 3, DARK);
      this.map(X, l.y + this.lh + 2, DARK);
    }
    drawLetter(this, l.m, l.x, l.y - l.z, L);
  }
}
