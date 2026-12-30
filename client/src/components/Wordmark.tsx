import { GameRune } from "@/pixel/react";

/** The name, with its pebble. */
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex select-none items-center gap-2.5">
      <GameRune game="sandbox" size={38} lit />
      {!compact && <span className="text-3xl leading-none">Pebble</span>}
    </span>
  );
}
