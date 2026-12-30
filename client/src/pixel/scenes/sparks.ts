import { rnd } from "../math";
import { CLEAR } from "../palette";
import { Stage, calm } from "../surface";

/** Sparks in front of everything, never in the way of a tap. Asleep when empty. */
export class SparkScene extends Stage {
  private clean = false;

  protected scale(w: number) {
    return w < 620 ? 2 : 3;
  }
  frame(now: number, dt: number) {
    if (this.parts.length || !this.clean) super.frame(now, dt);
  }
  protected draw() {
    this.buf.fill(CLEAR);
    this.drawParts();
    this.clean = !this.parts.length;
  }
  /** `n` sparks from a point of the screen (CSS pixels). */
  burst(x: number, y: number, n: number, speed: number, c = [5, 8, 8, 7, 6]) {
    if (calm.matches || document.hidden) return;
    for (let i = 0; i < n; i++) {
      const a = rnd(Math.PI * 2), v = speed * rnd(0.35, 1);
      this.add({ x: x / this.px, y: y / this.px, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35, g: speed * 1.5, drag: 1.4, life: rnd(0.3, 0.55 + speed / 220), c, star: i % 5 === 0, s: i % 3 ? 1 : 2 });
    }
  }
}
