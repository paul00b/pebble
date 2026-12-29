import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "@/lib/store";

const TONE = { info: "bg-ink text-paper", warn: "bg-ink text-paper", error: "bg-bad text-white" } as const;

/** Short-lived messages. They sit in the header band so they never cover the
 *  board, the hand or a button players need, and only the latest one shows. */
export function NoticeStack() {
  const notices = useStore((s) => s.notices);
  const dismiss = useStore((s) => s.dismissNotice);
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[max(0.4rem,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-1 px-16"
    >
      <AnimatePresence>
        {notices.slice(-1).map((n) => (
          <motion.button
            key={n.id}
            type="button"
            layout
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ type: "spring", stiffness: 460, damping: 36 }}
            onClick={() => dismiss(n.id)}
            className={`pointer-events-auto max-w-full truncate rounded-full px-4 py-2 text-sm font-medium ${TONE[n.kind]}`}
          >
            {n.text}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
