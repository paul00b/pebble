// Gartic's sheet of paper and its tools.
//
// The canvas always holds SIZE x SIZE pixels, whatever the screen: everybody
// paints the same pixels, so a fill stops at the same line for all, and resizing
// or opening the keyboard never costs a repaint.

import { useEffect, useImperativeHandle, useRef, type PointerEvent as ReactPointerEvent, type Ref } from "react";
import { cx } from "@/components/primitives";
import { socket } from "@/lib/socket";
import { useT } from "@/lib/useT";
import { undoDrawOp, type DrawOp } from "@shared/games";
import { useSize } from "./kit";

const SIZE = 1000;
const PAPER = "#ffffff";

export type Tool = "pencil" | "fill" | "eraser" | "line" | "rect" | "ellipse";
const COLORS = [
  ["black", "#16181d"], ["white", "#ffffff"], ["brown", "#9a5b2c"], ["red", "#e5293e"], ["orange", "#ff8a1f"],
  ["yellow", "#ffd21f"], ["green", "#2fae55"], ["blue", "#2f7de1"], ["purple", "#8b4fd9"], ["pink", "#ff8fbe"],
] as const;
/** Stroke widths, as a fraction of the sheet. */
const WIDTHS = [0.007, 0.018, 0.045];

export interface Brush {
  tool: Tool;
  color: string;
  width: number;
}
export const FIRST_BRUSH: Brush = { tool: "pencil", color: COLORS[0][1], width: WIDTHS[1] };

export interface BoardHandle {
  undo: () => void;
  clear: () => void;
}

/* ── Painting ────────────────────────────────────────────────────────────── */
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Fill the area around a point, then one pixel further: that pixel is the soft
 *  edge of the line, and would otherwise stay as a pale halo. */
function floodFill(ctx: CanvasRenderingContext2D, px: number, py: number, hex: string) {
  const x0 = Math.floor(px * SIZE);
  const y0 = Math.floor(py * SIZE);
  if (x0 < 0 || y0 < 0 || x0 >= SIZE || y0 >= SIZE) return;
  const img = ctx.getImageData(0, 0, SIZE, SIZE);
  const d = img.data;
  const at = (y0 * SIZE + x0) * 4;
  const [r0, g0, b0] = [d[at], d[at + 1], d[at + 2]];
  const [r, g, b] = rgb(hex);
  if (r0 === r && g0 === g && b0 === b) return;

  const inside = new Uint8Array(SIZE * SIZE);
  const same = (p: number) => {
    const i = p * 4;
    return !inside[p] && (d[i] - r0) ** 2 + (d[i + 1] - g0) ** 2 + (d[i + 2] - b0) ** 2 <= 48 * 48;
  };
  const stack = [y0 * SIZE + x0];
  while (stack.length) {
    const p = stack.pop()!;
    if (!same(p)) continue;
    const row = p - (p % SIZE);
    let left = p;
    while (left > row && same(left - 1)) left--;
    let up = false;
    let down = false;
    for (let q = left; q < row + SIZE && same(q); q++) {
      inside[q] = 1;
      const u = q >= SIZE && same(q - SIZE);
      if (u && !up) stack.push(q - SIZE);
      up = u;
      const v = q < SIZE * (SIZE - 1) && same(q + SIZE);
      if (v && !down) stack.push(q + SIZE);
      down = v;
    }
  }
  for (let p = 0; p < inside.length; p++) {
    const x = p % SIZE;
    if (inside[p] || (x > 0 && inside[p - 1]) || (x < SIZE - 1 && inside[p + 1]) || inside[p - SIZE] || inside[p + SIZE]) {
      d[p * 4] = r;
      d[p * 4 + 1] = g;
      d[p * 4 + 2] = b;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function paint(ctx: CanvasRenderingContext2D, op: DrawOp) {
  if (op.t === "clear") {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, SIZE, SIZE);
    return;
  }
  if (op.t === "fill") return floodFill(ctx, op.x, op.y, op.c);
  const [x0, y0, x1, y1] = [op.x0, op.y0, op.x1, op.y1].map((v) => v * SIZE);
  ctx.strokeStyle = op.c;
  ctx.lineWidth = Math.max(1, op.w * SIZE);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  if (op.t === "line") {
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
  } else if (op.t === "rect") {
    ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  } else {
    ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2);
  }
  ctx.stroke();
}

function repaint(ctx: CanvasRenderingContext2D, ops: DrawOp[]) {
  paint(ctx, { t: "clear" });
  const from = ops.map((o) => o.t).lastIndexOf("clear") + 1;
  for (let i = from; i < ops.length; i++) paint(ctx, ops[i]);
}

/* ── The sheet ───────────────────────────────────────────────────────────── */
interface Point {
  x: number;
  y: number;
}

/** The biggest square that fits in its parent. Mount one per turn. */
export function GarticBoard({ canDraw, brush, handle }: { canDraw: boolean; brush: Brush; handle?: Ref<BoardHandle> }) {
  const t = useT();
  const box = useSize<HTMLDivElement>();
  const side = Math.max(0, Math.min(box.width, box.height) - 4);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ops = useRef<DrawOp[]>([]);
  /** What I drew since I last asked the server for the drawing: its answer can't
   *  contain it yet. */
  const unsynced = useRef<DrawOp[]>([]);
  const gesture = useRef<{ pointer: number; id: number; brush: Brush; start: Point; last: Point; before?: HTMLCanvasElement } | null>(null);
  const penSeen = useRef(false);

  const ctx = () => canvas.current!.getContext("2d", { willReadFrequently: true })!;

  useEffect(() => {
    repaint(ctx(), ops.current);
    const onOp = (op: DrawOp) => {
      ops.current.push(op);
      paint(ctx(), op);
    };
    const onUndo = () => {
      undoDrawOp(ops.current);
      repaint(ctx(), ops.current);
    };
    const onSync = (all: DrawOp[]) => {
      ops.current = [...all, ...unsynced.current];
      repaint(ctx(), ops.current);
    };
    const request = () => {
      unsynced.current = [];
      socket.emit("draw:request");
    };
    socket.on("draw:op", onOp);
    socket.on("draw:undo", onUndo);
    socket.on("draw:sync", onSync);
    socket.on("connect", request); // strokes were missed while offline
    request();
    return () => {
      socket.off("draw:op", onOp);
      socket.off("draw:undo", onUndo);
      socket.off("draw:sync", onSync);
      socket.off("connect", request);
    };
  }, []);

  const commit = (op: DrawOp) => {
    ops.current.push(op);
    unsynced.current.push(op);
    paint(ctx(), op);
    socket.emit("draw:op", op);
  };
  const undo = () => {
    if (!canDraw || gesture.current || ops.current.length === 0) return;
    undoDrawOp(ops.current);
    undoDrawOp(unsynced.current);
    repaint(ctx(), ops.current);
    socket.emit("draw:undo");
  };
  const clear = () => {
    const last = ops.current.at(-1);
    if (canDraw && !gesture.current && last && last.t !== "clear") commit({ t: "clear" });
  };
  useImperativeHandle(handle, () => ({ undo, clear }));

  const undoRef = useRef(undo);
  undoRef.current = undo;
  useEffect(() => {
    if (!canDraw) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undoRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canDraw]);

  const point = (e: { clientX: number; clientY: number }): Point => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const segment = (g: NonNullable<typeof gesture.current>, a: Point, b: Point): DrawOp => ({
    t: g.brush.tool === "rect" || g.brush.tool === "ellipse" ? g.brush.tool : "line",
    x0: a.x, y0: a.y, x1: b.x, y1: b.y,
    c: g.brush.tool === "eraser" ? PAPER : g.brush.color,
    w: g.brush.tool === "eraser" ? g.brush.width * 1.6 : g.brush.width,
    s: g.id,
  });
  const isShape = (tool: Tool) => tool === "line" || tool === "rect" || tool === "ellipse";

  const down = (e: ReactPointerEvent) => {
    if (!canDraw || gesture.current || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (e.pointerType === "pen") penSeen.current = true;
    else if (e.pointerType === "touch" && penSeen.current) return; // the palm, not the pen
    e.preventDefault();
    const p = point(e);
    const id = ops.current.reduce((max, o) => Math.max(max, o.t === "clear" ? 0 : o.s ?? 0), 0) + 1;
    if (brush.tool === "fill") return commit({ t: "fill", x: p.x, y: p.y, c: brush.color, s: id });
    canvas.current!.setPointerCapture(e.pointerId);
    const g = { pointer: e.pointerId, id, brush, start: p, last: p, before: undefined as HTMLCanvasElement | undefined };
    gesture.current = g;
    if (isShape(brush.tool)) {
      g.before = document.createElement("canvas");
      g.before.width = g.before.height = SIZE;
      g.before.getContext("2d")!.drawImage(canvas.current!, 0, 0);
    } else commit(segment(g, p, p)); // a tap leaves a dot
  };
  const move = (e: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointer) return;
    if (g.before) {
      g.last = point(e);
      ctx().drawImage(g.before, 0, 0);
      paint(ctx(), segment(g, g.start, g.last));
      return;
    }
    // Every position between two frames, minus the ones too close to matter.
    const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const step of all.length ? all : [e]) {
      const p = point(step);
      if (Math.hypot(p.x - g.last.x, p.y - g.last.y) < 0.005) continue;
      commit(segment(g, g.last, p));
      g.last = p;
    }
  };
  const up = (e: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointer) return;
    gesture.current = null;
    if (!g.before) return;
    ctx().drawImage(g.before, 0, 0);
    if (Math.hypot(g.last.x - g.start.x, g.last.y - g.start.y) > 0.01) commit(segment(g, g.start, g.last));
  };

  return (
    <div ref={box.ref} className="relative min-h-24 min-w-0 flex-1">
      <canvas
        ref={canvas}
        width={SIZE}
        height={SIZE}
        role="img"
        aria-label={t("ga.canvas")}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => canDraw && e.preventDefault()}
        className="piece absolute left-1/2 top-0 -translate-x-1/2 select-none lg:top-1/2 lg:-translate-y-1/2 rounded-card"
        style={{ width: side, height: side, touchAction: canDraw ? "none" : "auto", cursor: canDraw ? "crosshair" : undefined }}
      />
    </div>
  );
}

/* ── The tools ───────────────────────────────────────────────────────────── */
const PATHS: Record<Tool | "undo" | "clear", string> = {
  pencil: "M4 20l1-4.5L16.5 4a2.1 2.1 0 013 3L8 18.5zM14.5 6l3 3",
  fill: "M11 3.5l8 8-7 7a2 2 0 01-2.8 0l-4.7-4.7a2 2 0 010-2.8zM4 12.5h14.5M20.5 15.5s1.5 2 1.5 3a1.5 1.5 0 01-3 0c0-1 1.5-3 1.5-3",
  eraser: "M8.5 19.5l-4.6-4.6a1.8 1.8 0 010-2.5l8-8a1.8 1.8 0 012.5 0l5.2 5.2a1.8 1.8 0 010 2.5l-7.4 7.4zM8 8.5l7.5 7.5M8.5 19.5H20",
  line: "M5 19L19 5",
  rect: "M4 6h16v12H4z",
  ellipse: "M12 5a7 7 0 100 14 7 7 0 000-14",
  undo: "M8.5 5L4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 010 11h-3",
  clear: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
};

function Glyph({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Two lines under the sheet on a phone, a column on its left when there's width. */
export function GarticTools({ brush, onChange, onUndo, onClear }: { brush: Brush; onChange: (b: Brush) => void; onUndo: () => void; onClear: () => void }) {
  const t = useT();
  const key = "grid h-11 min-w-0 place-items-center rounded-lg transition-colors short:h-9";
  const toolButton = (tool: Tool, extra?: string) => (
    <button
      key={tool}
      type="button"
      aria-label={t(`ga.tool.${tool}`)}
      title={t(`ga.tool.${tool}`)}
      aria-pressed={brush.tool === tool}
      onClick={() => onChange({ ...brush, tool })}
      className={cx(key, brush.tool === tool ? "bg-ink text-night" : "hover:bg-ink/8", extra)}
    >
      <Glyph name={tool} />
    </button>
  );
  return (
    <div className="flex shrink-0 flex-col gap-1 rounded-control bg-paper p-1 lg:w-24 lg:justify-center lg:self-center sm:short:w-36 sm:short:self-center">
      <div role="group" aria-label={t("ga.colors")} className="grid grid-cols-10 lg:grid-cols-2 sm:short:grid-cols-4">
        {COLORS.map(([name, hex]) => {
          const on = brush.color === hex && brush.tool !== "eraser";
          return (
            <button
              key={name}
              type="button"
              aria-label={t(`ga.color.${name}`)}
              title={t(`ga.color.${name}`)}
              aria-pressed={on}
              // Picking a colour means wanting to use it: drop the eraser.
              onClick={() => onChange({ ...brush, color: hex, tool: brush.tool === "eraser" ? "pencil" : brush.tool })}
              className="grid h-10 min-w-0 place-items-center short:h-8"
            >
              <span
                className={cx("block h-8 w-[84%] rounded-md transition-transform short:h-6", on ? "scale-110 outline-3 outline-ink" : "ring-1 ring-inset ring-ink/25")}
                style={{ background: hex }}
              />
            </button>
          );
        })}
      </div>
      <div role="group" aria-label={t("ga.tools")} className="grid grid-cols-8 sm:grid-cols-11 lg:grid-cols-2 sm:short:grid-cols-4">
        {toolButton("pencil")}
        {toolButton("fill")}
        {toolButton("eraser")}
        {toolButton("line", "max-sm:hidden")}
        {toolButton("rect", "max-sm:hidden")}
        {toolButton("ellipse", "max-sm:hidden")}
        {WIDTHS.map((w, i) => (
          <button
            key={w}
            type="button"
            aria-label={t(`ga.size.${i}`)}
            title={t(`ga.size.${i}`)}
            aria-pressed={brush.width === w}
            onClick={() => onChange({ ...brush, width: w })}
            className={cx(key, brush.width === w ? "bg-ink/12 outline-2 -outline-offset-2 outline-ink" : "hover:bg-ink/8")}
          >
            <span className="rounded-full bg-ink" style={{ width: 5 + i * 7, height: 5 + i * 7 }} />
          </button>
        ))}
        <button type="button" aria-label={t("ga.undo")} title={t("ga.undo")} onClick={onUndo} className={cx(key, "hover:bg-ink/8 active:bg-ink/15")}>
          <Glyph name="undo" />
        </button>
        <button type="button" aria-label={t("ga.clear")} title={t("ga.clear")} onClick={onClear} className={cx(key, "text-bad hover:bg-ink/8 active:bg-ink/15")}>
          <Glyph name="clear" />
        </button>
      </div>
    </div>
  );
}

