import { useEffect, useRef } from "react";
import { onSound, type SoundName } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { PixelStage } from "@/pixel/react";
import { SparkScene } from "@/pixel/scenes/sparks";
import { TableScene } from "@/pixel/scenes/table";

/** What each sound looks like: a wave of light on the ground (strength), and sparks
 *  (how many, how fast). */
const FX: Partial<Record<SoundName, [wave: number, sparks: number, speed: number, colours?: number[]]>> = {
  place: [0.5, 9, 60],
  flip: [0.35, 6, 50, [5, 5, 4, 3]],
  scoop: [0.5, 10, 60, [7, 7, 6]],
  right: [0.7, 16, 90],
  wrong: [0.5, 8, 45, [7, 7, 6]],
  clear: [1, 26, 120],
  alert: [0.8, 0, 0],
  turn: [0.9, 0, 0],
  win: [1.6, 40, 150],
  explode: [2.2, 70, 210, [5, 8, 7, 7, 6]],
};

/**
 * The light of the whole app, mounted once: the ground behind every screen and the
 * sparks in front of it. Purely visual. Games light it without knowing about it:
 *  - `data-light` (or "soft") on an element that matters right now,
 *  - `outline-hot` on a selected card,
 *  - `playSound()`: the sound of an event also gives its flash.
 */
export function Ambiance() {
  const table = useRef<TableScene | null>(null);
  const sparks = useRef<SparkScene | null>(null);

  useEffect(() => {
    const last = { x: 0, y: 0, at: -1e9 };
    const down = (e: PointerEvent) => {
      last.x = e.clientX;
      last.y = e.clientY;
      last.at = performance.now();
      const el = (e.target as Element | null)?.closest?.("button, [role=button], a");
      if (el && !(el as HTMLButtonElement).disabled) sparks.current?.burst(last.x, last.y, 5, 42);
    };
    window.addEventListener("pointerdown", down, { capture: true, passive: true });
    const quiet = onSound((name) => {
      const fx = FX[name];
      if (!fx) return;
      // My own move: where I touched. Someone else's: the middle of the board.
      const mine = performance.now() - last.at < 900, big = fx[0] > 1.2;
      const box = document.querySelector("#root main")?.getBoundingClientRect();
      const x = mine && !big ? last.x : box ? box.left + box.width / 2 : innerWidth / 2;
      const y = mine && !big ? last.y : box ? box.top + box.height * 0.45 : innerHeight / 2;
      table.current?.wave(x, y, fx[0]);
      if (fx[1] && (mine || big)) sparks.current?.burst(x, y, fx[1], fx[2], fx[3]);
    });
    // With reduced motion the ground only redraws when something changed.
    const unsub = useStore.subscribe(() => table.current?.wake(300));
    return () => {
      window.removeEventListener("pointerdown", down, { capture: true });
      quiet();
      unsub();
    };
  }, []);

  return (
    <>
      <PixelStage make={(cv) => new TableScene(cv)} onScene={(s) => (table.current = s)} className="pointer-events-none fixed inset-0 -z-10" />
      <PixelStage make={(cv) => new SparkScene(cv)} onScene={(s) => (sparks.current = s)} className="pointer-events-none fixed inset-0 z-[70]" />
    </>
  );
}
