import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { IconButton } from "./primitives";
import { useT } from "@/lib/useT";

/** Bottom sheet on phones, centred dialog from `sm` up. Scrolls inside itself,
 *  closes on Escape / backdrop, traps nothing it doesn't own. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  /** Omit for a sheet the player must answer (no close button, no backdrop close). */
  onClose?: () => void;
  title?: ReactNode;
  children: ReactNode;
  /** Stays visible under the scrolling body. Put the main action here. */
  footer?: ReactNode;
  wide?: boolean;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current?.();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-x-0 top-0 z-50 flex h-[var(--app-h,100dvh)] items-end justify-center bg-ink/55 sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => onClose?.()}
        >
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : undefined}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            className={`flex max-h-[92%] w-full flex-col overflow-hidden rounded-t-3xl bg-paper text-ink outline-none sm:max-h-[90%] sm:rounded-3xl ${
              wide ? "sm:max-w-2xl" : "sm:max-w-md"
            }`}
          >
            {(title || onClose) && (
              <div className="flex shrink-0 items-center justify-between gap-3 pb-1 pl-5 pr-2 pt-3">
                <h2 className="min-w-0 font-display text-2xl leading-tight">{title}</h2>
                {onClose && <IconButton icon="close" label={t("common.close")} onClick={onClose} />}
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1">{children}</div>
            {footer && (
              <div className="shrink-0 border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{footer}</div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
