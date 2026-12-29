import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconButton, cx } from "@/components/primitives";
import { socket } from "@/lib/socket";
import { useT } from "@/lib/useT";
import type { DrawOp } from "@shared";

/* Canvas background - also what the eraser paints with. */
const BG = "#ffffff";

/* Palette + brush sizes (CSS px at the canvas's displayed width). */
const COLORS = [
  "#14203a", "#ffffff", "#fb7185", "#fb923c", "#facc15",
  "#4ade80", "#38bdf8", "#a78bfa", "#f472b6", "#a16207",
];
const BRUSHES = [2, 5, 12, 28];

type Tool = "pencil" | "line" | "rect" | "ellipse" | "fill" | "eraser";
const TOOLS: Tool[] = ["pencil", "line", "rect", "ellipse", "fill", "eraser"];

/** Tool glyphs, same stroke as components/Icon.tsx. */
const TOOL_PATH: Record<Tool, ReactNode> = {
  pencil: <path d="M4 20l1-4.6L16.6 3.8a2 2 0 0 1 2.8 0l.8.8a2 2 0 0 1 0 2.8L8.6 19z" />,
  line: <path d="M5 19L19 5" />,
  rect: <rect x="4" y="6" width="16" height="12" rx="1.5" />,
  ellipse: <circle cx="12" cy="12" r="8" />,
  fill: <path d="M12 3s6 6.6 6 10.5a6 6 0 0 1-12 0C6 9.6 12 3 12 3z" />,
  eraser: <path d="M9 19l-5-5a1.5 1.5 0 0 1 0-2l7.5-7.5a1.5 1.5 0 0 1 2 0L19 10a1.5 1.5 0 0 1 0 2l-7 7zM8 8l7.5 7.5M8 19h12" />,
};

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

/** Flood-fill the contiguous region at (px,py) - normalized - with `hex`. */
function floodFill(ctx: CanvasRenderingContext2D, W: number, H: number, px: number, py: number, hex: string) {
  const x = Math.round(px * W);
  const y = Math.round(py * H);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const start = (y * W + x) * 4;
  const tr = d[start], tg = d[start + 1], tb = d[start + 2], ta = d[start + 3];
  const [fr, fg, fb] = hexToRgb(hex);
  // Nothing to do if the spot already holds the target colour.
  if (Math.abs(tr - fr) < 4 && Math.abs(tg - fg) < 4 && Math.abs(tb - fb) < 4 && ta === 255) return;

  const TOL = 48 * 48; // squared tolerance, soaks up anti-aliased edges
  const matches = (i: number) => {
    const dr = d[i] - tr, dg = d[i + 1] - tg, db = d[i + 2] - tb, da = d[i + 3] - ta;
    return dr * dr + dg * dg + db * db + da * da <= TOL;
  };

  const stack = [y * W + x];
  while (stack.length) {
    const p = stack.pop()!;
    const i = p * 4;
    if (!matches(i)) continue;
    d[i] = fr; d[i + 1] = fg; d[i + 2] = fb; d[i + 3] = 255;
    const cx = p % W, cy = (p / W) | 0;
    if (cx > 0) stack.push(p - 1);
    if (cx < W - 1) stack.push(p + 1);
    if (cy > 0) stack.push(p - W);
    if (cy < H - 1) stack.push(p + W);
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Shared real-time drawing surface: a sheet of paper and, for whoever draws, the
 * pencil case under it. Ops are emitted as normalized (0–1)
 * drawing ops on a `<channel>:*` Socket.IO side-channel; every viewer replays
 * them. Tools: freehand pencil, straight line, rectangle, ellipse, flood fill
 * and an eraser (paints the background). Used by Gartic (`channel="draw"`).
 */
export function DrawBoard({
  canDraw,
  channel = "draw",
  wrapClassName = "w-full max-w-2xl self-center",
}: {
  canDraw: boolean;
  channel?: "draw" | "board";
  wrapClassName?: string;
}) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const opsRef = useRef<DrawOp[]>([]);
  const drawing = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null); // shape anchor
  const last = useRef<{ x: number; y: number } | null>(null); // previous / current point
  const [tool, setTool] = useState<Tool>("pencil");
  const [color, setColor] = useState(COLORS[0]);
  const [brush, setBrush] = useState(BRUSHES[1]);
  // Keep the latest tool settings reachable from pointer handlers.
  const settings = useRef({ tool, color, brush });
  settings.current = { tool, color, brush };

  // Event names for this channel. Both channels share signatures, so we cast to
  // the `draw:*` literals at the socket boundary.
  const evOp = `${channel}:op` as "draw:op";
  const evSync = `${channel}:sync` as "draw:sync";
  const evRequest = `${channel}:request` as "draw:request";

  const applyOp = (ctx: CanvasRenderingContext2D, op: DrawOp, W: number, H: number) => {
    if (op.t === "clear") return;
    if (op.t === "fill") {
      floodFill(ctx, W, H, op.x, op.y, op.c);
      return;
    }
    ctx.strokeStyle = op.c;
    ctx.lineWidth = Math.max(1, op.w * W);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (op.t === "line") {
      ctx.beginPath();
      ctx.moveTo(op.x0 * W, op.y0 * H);
      ctx.lineTo(op.x1 * W, op.y1 * H);
      ctx.stroke();
    } else if (op.t === "rect") {
      ctx.strokeRect(
        Math.min(op.x0, op.x1) * W,
        Math.min(op.y0, op.y1) * H,
        Math.abs(op.x1 - op.x0) * W,
        Math.abs(op.y1 - op.y0) * H
      );
    } else if (op.t === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(
        ((op.x0 + op.x1) / 2) * W,
        ((op.y0 + op.y1) / 2) * H,
        Math.max(1, (Math.abs(op.x1 - op.x0) / 2) * W),
        Math.max(1, (Math.abs(op.y1 - op.y0) / 2) * H),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
  };

  const paintBg = (ctx: CanvasRenderingContext2D, W: number, H: number) => {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
  };

  const redraw = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    paintBg(ctx, c.width, c.height);
    for (const op of opsRef.current) applyOp(ctx, op, c.width, c.height);
  };

  // Fit the backing store to the displayed size (× dpr) and repaint.
  const fit = () => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    redraw();
  };

  useEffect(() => {
    fit();
    const ro = new ResizeObserver(fit);
    if (canvasRef.current) ro.observe(canvasRef.current);

    const onOp = (op: DrawOp) => {
      const c = canvasRef.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      if (op.t === "clear") {
        opsRef.current = [];
        paintBg(ctx, c.width, c.height);
      } else {
        opsRef.current.push(op);
        applyOp(ctx, op, c.width, c.height);
      }
    };
    const onSync = (ops: DrawOp[]) => {
      opsRef.current = ops.slice();
      redraw();
    };

    socket.on(evOp, onOp);
    socket.on(evSync, onSync);
    // Pull whatever has already been drawn (late join / reconnect).
    socket.emit(evRequest);

    return () => {
      ro.disconnect();
      socket.off(evOp, onOp);
      socket.off(evSync, onSync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel]);

  const pos = (e: React.PointerEvent) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  /** Stroke width as a fraction of canvas width (so it scales on resize). */
  const strokeW = () => settings.current.brush / canvasRef.current!.getBoundingClientRect().width;

  /** Build the op for the current shape tool between two normalized points. */
  const shapeOp = (a: { x: number; y: number }, b: { x: number; y: number }): DrawOp => {
    const base = { x0: a.x, y0: a.y, x1: b.x, y1: b.y, c: settings.current.color, w: strokeW() };
    const tl = settings.current.tool;
    if (tl === "rect") return { t: "rect", ...base };
    if (tl === "ellipse") return { t: "ellipse", ...base };
    return { t: "line", ...base };
  };

  const commit = (op: DrawOp) => {
    opsRef.current.push(op);
    const c = canvasRef.current!;
    const ctx = c.getContext("2d");
    if (ctx) applyOp(ctx, op, c.width, c.height);
    socket.emit(evOp, op);
  };

  const onDown = (e: React.PointerEvent) => {
    if (!canDraw) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = pos(e);

    if (settings.current.tool === "fill") {
      commit({ t: "fill", x: p.x, y: p.y, c: settings.current.color });
      return;
    }
    drawing.current = true;
    start.current = p;
    last.current = p;
  };

  const onMove = (e: React.PointerEvent) => {
    if (!canDraw || !drawing.current || !last.current) return;
    const p = pos(e);
    const tl = settings.current.tool;

    if (tl === "pencil" || tl === "eraser") {
      const op: DrawOp = {
        t: "line",
        x0: last.current.x,
        y0: last.current.y,
        x1: p.x,
        y1: p.y,
        c: tl === "eraser" ? BG : settings.current.color,
        w: strokeW(),
      };
      last.current = p;
      commit(op);
    } else {
      // Shape tools: live preview without emitting until the pointer lifts.
      last.current = p;
      redraw();
      const c = canvasRef.current!;
      const ctx = c.getContext("2d");
      if (ctx && start.current) applyOp(ctx, shapeOp(start.current, p), c.width, c.height);
    }
  };

  const onUp = () => {
    const tl = settings.current.tool;
    if (drawing.current && start.current && last.current &&
        (tl === "line" || tl === "rect" || tl === "ellipse")) {
      commit(shapeOp(start.current, last.current));
    }
    drawing.current = false;
    start.current = null;
    last.current = null;
  };

  const clear = () => {
    opsRef.current = [];
    redraw();
    socket.emit(evOp, { t: "clear" });
  };

  return (
    <div className={cx("flex flex-col gap-2", wrapClassName)}>
      <canvas
        ref={canvasRef}
        aria-label={t("board.title")}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="aspect-[4/3] w-full rounded-control bg-white outline-2 -outline-offset-2 outline-line"
        style={{ touchAction: "none", cursor: canDraw ? "crosshair" : "default" }}
      />
      {canDraw && (
        <div className="flex flex-col gap-1 sm:gap-1.5">
          <div className="flex items-center justify-between gap-1">
            {TOOLS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setTool(id)}
                title={t(`board.tool.${id}`)}
                aria-label={t(`board.tool.${id}`)}
                aria-pressed={tool === id}
                className={cx(
                  "grid h-11 min-w-0 max-w-16 flex-1 place-items-center rounded-control transition",
                  tool === id ? "bg-ink text-paper" : "bg-ink/8 text-ink hover:bg-ink/15"
                )}
              >
                <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {TOOL_PATH[id]}
                </svg>
              </button>
            ))}
            <IconButton icon="trash" label={t("board.clear")} onClick={clear} />
          </div>
          <div className="flex items-center gap-2">
            <div className="grid min-w-0 flex-1 grid-cols-5 sm:grid-cols-10">
              {COLORS.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setColor(c);
                    if (tool === "eraser") setTool("pencil");
                  }}
                  aria-label={t(`board.color.${i}`)}
                  aria-pressed={color === c}
                  className="grid h-10 place-items-center"
                >
                  <span
                    className={cx(
                      "pebble-b block h-7 w-8 transition",
                      color === c && tool !== "eraser" ? "outline-3 outline-offset-2 outline-ink" : "outline-1 outline-line"
                    )}
                    style={{ background: c }}
                  />
                </button>
              ))}
            </div>
            <div className="grid shrink-0 grid-cols-2 sm:grid-cols-4">
              {BRUSHES.map((b, i) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBrush(b)}
                  aria-label={t(`board.size.${i}`)}
                  aria-pressed={brush === b}
                  className={cx("grid h-10 w-10 place-items-center rounded-control transition", brush === b ? "bg-ink text-paper" : "text-ink hover:bg-ink/8")}
                >
                  <span className="rounded-full bg-current" style={{ width: 4 + i * 5, height: 4 + i * 5 }} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
