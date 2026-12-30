// The bridge between React and the pixel engine.

import { useEffect, useRef, useState } from "react";
import type { GameId, SpiritId } from "@shared";
import { CLEAR, onPalette, tintIndex } from "./palette";
import { Spirit } from "./spirits";
import { drawRune } from "./stone";
import { Surface, type Stage } from "./surface";

/** An animated scene that fills its box. `make` runs once; keep the scene through
 *  `onScene` to send it news. Purely visual: put anything that matters in the DOM. */
export function PixelStage<S extends Stage>({ make, onScene, className }: { make: (cv: HTMLCanvasElement) => S; onScene?: (s: S) => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const args = useRef({ make, onScene });
  args.current = { make, onScene };
  useEffect(() => {
    const scene = args.current.make(ref.current!);
    args.current.onScene?.(scene);
    scene.start();
    return () => scene.stop();
  }, []);
  return (
    <div aria-hidden className={`overflow-hidden ${className ?? ""}`}>
      <canvas ref={ref} className="pixelated block" />
    </div>
  );
}

/** A still drawing, `w` x `h` pixels shown `px` CSS pixels each. */
function Still({ w, h, px, draw, id, className }: { w: number; h: number; px: number; draw: (s: Surface) => void; id: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [rev, setRev] = useState(0);
  useEffect(() => onPalette(() => setRev((n) => n + 1)), []);
  useEffect(() => {
    const cx = ref.current!.getContext("2d")!, s = new Surface(), img = cx.createImageData(w, h);
    s.size(w, h);
    s.buf.fill(CLEAR);
    draw(s);
    s.blit(new Uint32Array(img.data.buffer));
    cx.putImageData(img, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, w, h, rev]);
  return <canvas ref={ref} width={w} height={h} aria-hidden className={`pixelated block shrink-0 ${className ?? ""}`} style={{ width: w * px, height: h * px }} />;
}

/** How big a drawn pixel can be at this size and still land on real pixels. */
const fine = (wanted: number) => {
  const d = window.devicePixelRatio || 1;
  return Math.max(1, Math.round(wanted * d)) / d;
};

/** A spirit on a tile of its player's colour. */
export function Portrait({ spirit, color, size }: { spirit: SpiritId; color: string; size: number }) {
  const px = fine(size < 34 ? 1 : size < 60 ? 1.34 : size / 40), n = Math.round(size / px), k = Math.min(1.6, Math.max(0.62, n / 36));
  return (
    <Still
      w={n}
      h={n}
      px={size / n}
      id={`${spirit}${color}${n}`}
      draw={(s) => {
        const c = tintIndex(color);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const a = Math.min(x, n - 1 - x), b = Math.min(y, n - 1 - y);
          if (a + b >= Math.max(1, Math.round(n / 18))) s.put(x, y, c);
        }
        const p = new Spirit(spirit, n / 2, n - Math.max(2, n * 0.08), k);
        p.still = true;
        p.blink = 9;
        const tile = s.buf.slice();
        p.draw(s, null, 0.4);
        for (let i = 0; i < tile.length; i++) if (tile[i] === CLEAR) s.buf[i] = CLEAR; // nothing out of the tile
      }}
    />
  );
}

/** The pebble of a game, with its sign carved in. `lit`: the carving glows. */
export function GameRune({ game, size, lit = false }: { game: GameId | "sandbox"; size: number; lit?: boolean }) {
  const k = size < 40 ? 1 : 2, n = 27 * k, px = fine(size / n);
  return <Still w={n} h={24 * k} px={px} id={`${game}${lit}`} draw={(s) => drawRune(s, game, n / 2, 11 * k, k, lit ? 1 : 0)} />;
}

