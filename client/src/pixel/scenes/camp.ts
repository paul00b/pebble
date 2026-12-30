import type { SpiritId } from "@shared";
import { playSound } from "@/lib/sound";
import { rnd } from "../math";
import { Night } from "../night";
import { Spirit } from "../spirits";
import { Stage, calm } from "../surface";

export interface Camper {
  id: string;
  spirit: SpiritId;
  /** Palette index of the player's colour (their ring on the ground). */
  tint: number;
  away?: boolean;
}

/** Where `n` people sit around a fire, in fractions of the stage. Shared with the
 *  DOM labels, so names always sit under the right spirit. */
export function seats(n: number, width: number, height: number) {
  const slot = 78, perRow = Math.max(2, Math.floor((width - 70) / slot)), rows = Math.min(3, Math.ceil(n / perRow));
  const out: { x: number; y: number; w: number }[] = [];
  const top = height < 190 ? 0.62 : 0.56, bottom = 1 - 27 / height;
  for (let r = 0, left = n; r < rows; r++) {
    const here = Math.ceil(left / (rows - r)), half = Math.ceil(here / 2), w = Math.min(120, (width - 70) / Math.max(2, half * 2));
    left -= here;
    const y = rows === 1 ? bottom - 0.02 : top + ((bottom - top) * r) / (rows - 1);
    for (let i = 0; i < here; i++) {
      const side = i % 2 ? 1 : -1, step = (i >> 1) + 0.5;
      out.push({ x: 0.5 + (side * (35 + step * w)) / width, y: y - (rows === 1 ? 0.07 * (((i >> 1) + (i % 2)) % 2) : 0), w });
    }
  }
  return out;
}

/** The people in the room around the fire. Newcomers fall from the sky. Also the
 *  end of every game, where the winners dance. */
export class CampScene extends Stage {
  private night!: Night;
  private people = new Map<string, { s: Spirit; tint: number }>();
  private list: Camper[] = [];
  private winners = new Set<string>();
  private first = true;
  fx = 0;
  fy = 0;
  /** Seconds of party left. */
  party = 0;

  protected scale(w: number) {
    return w < 1500 ? 2 : 3;
  }
  protected layout() {
    const { W, H } = this, hor = H * 0.4;
    this.night = new Night(this, {
      hor, base: H * 0.5, moon: { x: W * 0.82, y: Math.max(12, H * 0.17), r: Math.max(6, Math.min(11, H * 0.09)) },
      pines: [[3, H * 0.4, hor + 4], [14, H * 0.27, hor + 3], [W - 4, H * 0.36, hor + 4], [W - 16, H * 0.24, hor + 3]],
    });
    this.fx = Math.round(W / 2);
    this.fy = Math.round(H * 0.8);
    this.place();
  }
  sync(list: Camper[], winners: string[] = []) {
    const won = winners.filter((w) => !this.winners.has(w));
    this.list = list;
    this.winners = new Set(winners);
    this.place();
    if (won.length) this.party = 6;
    this.wake();
  }
  private place() {
    if (!this.W || !this.list.length) return;
    const at = seats(this.list.length, this.W * this.px, this.H * this.px), here = new Set(this.list.map((p) => p.id));
    for (const id of this.people.keys()) if (!here.has(id)) this.people.delete(id);
    this.list.forEach((p, i) => {
      const x = Math.round(at[i].x * this.W), y = Math.round(at[i].y * this.H), old = this.people.get(p.id);
      if (old && old.s.id === p.spirit) {
        if (old.s.x !== x || old.s.y !== y) old.s.hop(60);
        old.s.x = x;
        old.s.y = y;
        old.tint = p.tint;
      } else {
        const s = new Spirit(p.spirit, x, y, 1);
        if (!calm.matches) {
          s.z = this.H * (0.9 + (this.first ? i * 0.35 : 0));
          s.vz = -60;
        }
        s.onland = (f) => {
          if (f < 1.6) return;
          playSound("land", { k: 0.8 });
          playSound("spirit", { n: s.note });
          this.shake = 1.6;
          s.feel("joie", 1.3);
          for (const q of this.people.values()) if (q.s !== s) q.s.hop(34);
        };
        this.people.set(p.id, { s, tint: p.tint });
      }
      const s = this.people.get(p.id)!.s;
      s.soot = p.away ? 0.9 : 0;
    });
    this.first = false;
  }
  /** Make somebody jump and sing. */
  poke(id: string) {
    const p = this.people.get(id)?.s;
    if (!p) return;
    p.hop(92);
    p.feel("joie");
    this.sparks(p.x, p.y - p.ry * 2, 6);
    this.wake();
    playSound("spirit", { n: p.note });
  }
  protected press() {
    for (const [id, p] of this.people) if (p.s.hit(this.mx, this.my)) return this.poke(id);
  }
  protected draw(dt: number) {
    const { W, H, t } = this, wins = this.winners;
    this.party = Math.max(0, this.party - dt);
    const P = wins.size ? 1.3 : 1, L = this.fireLight(this.fx, this.fy, Math.max(34, H * 0.34) * P, 1.5 * P);
    this.night.draw(L);
    this.mist(this.night.hor - 4, 14);
    const look = this.my > 0 ? { x: this.mx, y: this.my } : null, all = [...this.people].sort((a, b) => a[1].s.y - b[1].s.y);
    let lit = false;
    const fire = () => {
      this.campfire(this.fx, this.fy, Math.max(20, Math.min(40, H * 0.27)) * P);
      lit = true;
    };
    for (const [id, { s, tint }] of all) {
      if (!lit && s.y > this.fy) fire();
      const won = wins.has(id), away = s.soot > 0;
      if (won && Math.random() < (this.party > 0 ? 0.14 : 0.03)) {
        s.hop(rnd(70, 115));
        s.feel("joie", 1);
        if (Math.random() < 0.4) this.sparks(s.x, s.y - 20, 5);
      }
      if (away) s.blink = 0;
      s.step(dt, this, look ?? { x: this.fx, y: this.fy - 12 });
      ring(this, s.x, s.y + 1, s.rx * s.k + 3, tint, won ? 2 : 1);
      s.draw(this, L, t);
    }
    if (!lit) fire();
    this.drawParts();
  }
}

/** A player's colour, as a ring under their feet. */
export function ring(s: Stage, x: number, y: number, r: number, c: number, thick = 1) {
  for (let q = 0; q < thick; q++) for (let a = 0; a < 6.28; a += 0.6 / r) s.put(Math.round(x + Math.cos(a) * (r + q)), Math.round(y + Math.sin(a) * (r + q) * 0.27), c);
}
