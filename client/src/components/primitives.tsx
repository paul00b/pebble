import { motion, type HTMLMotionProps } from "framer-motion";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import type { SpiritId } from "@shared";
import { Portrait } from "@/pixel/react";
import { playSound } from "@/lib/sound";
import { Icon, type IconName } from "./Icon";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/* ── Panel ──────────────────────────────────────────────────────────────── */
/** A raised surface. `tone="table"` is a quieter zone cut into the night. */
export function Panel({
  children,
  className,
  tone = "paper",
  ...rest
}: { children: ReactNode; className?: string; tone?: "paper" | "table" } & HTMLMotionProps<"div">) {
  return (
    <motion.div
      className={cx("notch", tone === "paper" ? "[--bg:var(--color-paper)]" : "[--bg:color-mix(in_oklab,var(--c2)_50%,var(--c1))]", className)}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/* ── Button ─────────────────────────────────────────────────────────────── */
type Variant = "primary" | "secondary" | "quiet" | "danger";
type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  /** The one thing to do now, the only warm button. At most one per screen. */
  primary: "slab glow [--bg:var(--c8)] text-night",
  /** Everything else that is a real choice. */
  secondary: "slab [--bg:var(--c3)] text-ink [--shine:12%]",
  /** Low-stakes, no box until hover. */
  quiet: "bg-transparent text-ink enabled:hover:bg-ink/10",
  danger: "slab [--bg:var(--color-bad)] text-night",
};
const SIZE: Record<Size, string> = {
  sm: "min-h-9.5 px-3 text-sm",
  md: "min-h-11 px-4 text-lg",
  lg: "min-h-13 px-6 text-xl",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  full?: boolean;
  icon?: IconName;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", full, icon, className, children, type = "button", onClick, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      onClick={(e) => {
        playSound("click");
        onClick?.(e);
      }}
      className={cx(
        "inline-flex items-center justify-center gap-2.5 text-center leading-none disabled:cursor-not-allowed disabled:[--bg:var(--c2)] disabled:text-soft",
        VARIANT[variant],
        SIZE[size],
        full && (variant === "quiet" ? "w-full" : "w-[calc(100%-6px)]"),
        className
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === "sm" ? 16.5 : 22} className="shrink-0" />}
      {children}
    </button>
  );
});

/** 44px square control. `label` is required: it is the accessible name. */
export function IconButton({
  icon,
  label,
  className,
  size = 22,
  ...rest
}: { icon: IconName; label: string; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "grid h-11 w-11 shrink-0 place-items-center text-ink hover:bg-ink/10 active:bg-ink/20 disabled:text-ink/35",
        className
      )}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

/* ── Avatar ─────────────────────────────────────────────────────────────── */
/** A player: their pebble spirit on a tile of their colour. */
export function Avatar({
  spirit,
  color,
  size = 44,
  dim,
  ring,
}: {
  spirit: SpiritId;
  color: string;
  size?: number;
  dim?: boolean;
  /** This player is the one who must act: warm frame, and the pebble hops. */
  ring?: boolean;
}) {
  return (
    <span className={cx("relative inline-block shrink-0 select-none", dim && "opacity-45 grayscale")} style={{ width: size, height: size }}>
      <span className={cx("block", ring && "animate-turn")}>
        <Portrait spirit={spirit} color={color} size={size} />
      </span>
      {ring && <span className="absolute -inset-1 border-3 border-hot" />}
    </span>
  );
}

/* ── Badge ──────────────────────────────────────────────────────────────── */
export function Badge({
  children,
  tone = "plain",
  className,
}: {
  children: ReactNode;
  tone?: "plain" | "ink" | "good" | "bad" | "warn";
  className?: string;
}) {
  const TONE = {
    plain: "bg-ink/12 text-ink",
    ink: "bg-ink text-night",
    good: "bg-good text-night",
    bad: "bg-bad text-night",
    warn: "bg-warn text-night",
  };
  return (
    <span className={cx("inline-flex items-center gap-1 px-2 py-0.5 text-xs leading-tight", TONE[tone], className)}>
      {children}
    </span>
  );
}

/* ── Fields ─────────────────────────────────────────────────────────────── */
export const TextField = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextField({ className, ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={cx(
          "min-h-12 w-full min-w-0 border-3 border-ink/45 bg-night px-3.5 text-lg text-ink caret-hot outline-none placeholder:text-soft focus:border-hot disabled:opacity-50",
          className
        )}
        {...rest}
      />
    );
  }
);

/** One choice among a few. */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  label,
  className,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx("flex gap-1 bg-night p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cx(
            "min-h-10 flex-1 px-2 text-sm leading-none",
            o.value === value ? "bg-ink text-night" : "text-ink enabled:hover:bg-ink/12",
            disabled && "cursor-default"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className={cx("flex min-h-11 items-center justify-between gap-4", !disabled && "cursor-pointer")}>
      <span className="min-w-0">
        <span className="block text-ink">{label}</span>
        {hint && <span className="block text-sm leading-snug text-soft">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!value)}
        className={cx("relative h-8 w-14 shrink-0 border-3 disabled:opacity-60", value ? "border-hot bg-hot" : "border-soft bg-night")}
      >
        <span
          className={cx("absolute left-0.5 top-0.5 h-5.5 w-5.5 transition-transform [transition-timing-function:steps(3)]", value ? "translate-x-6 bg-night" : "bg-soft")}
        />
      </button>
    </label>
  );
}

export function Stepper({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  disabled,
  format,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const text = format ? format(value) : String(value);
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-ink">{label}</span>
        {hint && <span className="block text-sm leading-snug text-soft">{hint}</span>}
      </span>
      {disabled ? (
        <span className="shrink-0 font-semibold tabular-nums">{text}</span>
      ) : (
        <span className="flex shrink-0 items-center">
          <IconButton icon="minus" label={`${label} -`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} />
          <span className="min-w-14 text-center font-semibold tabular-nums" aria-live="polite">{text}</span>
          <IconButton icon="plus" label={`${label} +`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} />
        </span>
      )}
    </div>
  );
}

/** A level from 0 to `max`: a row of blocks to drag or tap, with - and + at each
 *  end. A real range input lies on top, so keys and screen readers work. */
export function Level({ label, icon, value, max, off, onChange }: { label: string; icon: IconName; value: number; max: number; off?: boolean; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5"><Icon name={icon} />{label}</span>
        <span className="text-lg leading-none" aria-hidden>{off ? 0 : value}</span>
      </div>
      <div className="mt-1 flex items-center gap-1">
        <IconButton icon="minus" label={`${label} -`} disabled={value <= 0} onClick={() => onChange(value - 1)} className="-ml-2" />
        <div className="relative h-11 flex-1 has-focus-visible:outline-3 has-focus-visible:outline-hot">
          <div className="flex h-full items-center gap-1" aria-hidden>
            {Array.from({ length: max }, (_, i) => (
              <span key={i} className={cx("flex-1", i < value && !off ? "bg-hot" : "bg-ink/20")} style={{ height: `${36 + (i / max) * 52}%` }} />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={max}
            value={off ? 0 : value}
            aria-label={label}
            onChange={(e) => onChange(+e.target.value)}
            className="absolute -inset-x-2 inset-y-0 w-[calc(100%+1rem)] cursor-pointer opacity-0"
          />
        </div>
        <IconButton icon="plus" label={`${label} +`} disabled={value >= max && !off} onClick={() => onChange(value + 1)} className="-mr-2" />
      </div>
    </div>
  );
}
