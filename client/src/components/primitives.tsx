import { motion, type HTMLMotionProps } from "framer-motion";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/* ── Panel ──────────────────────────────────────────────────────────────── */
/** A flat white surface. `tone="table"` is a quieter zone cut into the table. */
export function Panel({
  children,
  className,
  tone = "paper",
  ...rest
}: { children: ReactNode; className?: string; tone?: "paper" | "table" } & HTMLMotionProps<"div">) {
  return (
    <motion.div
      className={cx("rounded-panel", tone === "paper" ? "bg-paper" : "bg-paper/40", className)}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/* ── Button ─────────────────────────────────────────────────────────────── */
type Variant = "primary" | "secondary" | "quiet" | "danger" | "ghost";
type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  /** The one thing to do now. At most one per screen. */
  primary: "bg-ink text-paper font-semibold enabled:hover:bg-ink/90",
  /** Everything else that is a real choice. */
  secondary: "bg-paper text-ink font-medium ring-1 ring-inset ring-line enabled:hover:ring-ink",
  /** Low-stakes, no box until hover. */
  quiet: "bg-transparent text-ink font-medium enabled:hover:bg-ink/8",
  danger: "bg-bad text-white font-semibold enabled:hover:brightness-95",
  ghost: "bg-paper text-ink", // LEGACY, use "secondary"
};
const SIZE: Record<Size, string> = {
  sm: "min-h-10 px-3.5 text-sm",
  md: "min-h-12 px-5 text-base",
  lg: "min-h-14 px-7 text-lg",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  full?: boolean;
  icon?: IconName;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", full, icon, className, children, type = "button", ...rest },
  ref
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      whileTap={rest.disabled ? undefined : { scale: 0.97 }}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-control text-center leading-tight transition-[background,filter,box-shadow] disabled:cursor-not-allowed disabled:opacity-45",
        VARIANT[variant],
        SIZE[size],
        full && "w-full",
        className
      )}
      {...(rest as HTMLMotionProps<"button">)}
    >
      {icon && <Icon name={icon} size={size === "lg" ? 22 : 18} />}
      {children}
    </motion.button>
  );
});

/** 44px square control. `label` is required: it is the accessible name. */
export function IconButton({
  icon,
  label,
  className,
  size = 20,
  ...rest
}: { icon: IconName; label: string; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink transition hover:bg-ink/8 active:bg-ink/15 disabled:opacity-40",
        className
      )}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

/* ── Avatar ─────────────────────────────────────────────────────────────── */
/** A painted pebble: solid player colour, one of three cuts. */
export function Avatar({
  emoji,
  color,
  size = 44,
  dim,
  ring,
}: {
  emoji: string;
  color: string;
  size?: number;
  dim?: boolean;
  /** Ink outline: this player is the active one. */
  ring?: boolean;
}) {
  const cut = ["pebble-a", "pebble-b", "pebble-c"][(emoji.codePointAt(0) ?? 0) % 3];
  return (
    <span
      className={cx("relative inline-grid shrink-0 select-none place-items-center leading-none", cut)}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.54,
        background: color,
        boxShadow: ring ? "0 0 0 2px #fff, 0 0 0 4.5px var(--color-ink)" : "0 0 0 2px #fff",
        opacity: dim ? 0.45 : 1,
        filter: dim ? "grayscale(0.7)" : undefined,
        transition: "opacity .25s, filter .25s",
      }}
    >
      {emoji}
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
    plain: "bg-ink/8 text-ink",
    ink: "bg-ink text-paper",
    good: "bg-good text-white",
    bad: "bg-bad text-white",
    warn: "bg-warn text-white",
  };
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", TONE[tone], className)}>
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
          "min-h-12 w-full min-w-0 rounded-control border-2 border-line bg-paper px-4 text-ink outline-none transition placeholder:text-ink/55 focus:border-ink disabled:opacity-50",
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
    <div role="radiogroup" aria-label={label} className={cx("flex gap-1 rounded-control bg-ink/8 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cx(
            "min-h-10 flex-1 rounded-[0.65rem] px-2.5 text-sm font-medium transition",
            o.value === value ? "bg-ink text-paper" : "text-ink enabled:hover:bg-ink/8",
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
        className={cx("relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60", value ? "bg-ink" : "bg-ink/25")}
      >
        <span
          className="absolute left-1 top-1 h-5 w-5 rounded-full bg-paper transition-transform"
          style={{ transform: value ? "translateX(1.25rem)" : undefined }}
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

/* ── LEGACY: only here while the game views move over. Do not use. ───────── */
export function GlassCard({ strong: _s, ...rest }: { children: ReactNode; className?: string; strong?: boolean } & HTMLMotionProps<"div">) {
  return <Panel {...rest} />;
}
