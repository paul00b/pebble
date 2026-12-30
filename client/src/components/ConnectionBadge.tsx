import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";

/** Invisible while everything's healthy; a bar across the top if the link drops. */
export function ConnectionBadge() {
  const status = useStore((s) => s.status);
  const t = useT();
  if (status === "online") return null;
  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 bg-hot px-4 py-1.5 text-night"
    >
      <span className="animate-ember h-2.5 w-2.5 bg-night" />
      {status === "connecting" ? t("conn.connecting") : t("conn.reconnecting")}
    </div>
  );
}
