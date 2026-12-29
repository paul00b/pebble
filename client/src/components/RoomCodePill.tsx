import { useState } from "react";
import { Icon } from "./Icon";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";

/** Share the invite: the phone's share sheet when there is one, else copy. */
export function useInvite(code: string) {
  const t = useT();
  const pushNotice = useStore((s) => s.pushNotice);
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/r/${code}`;
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  const invite = async () => {
    if (touch && navigator.share) {
      try {
        await navigator.share({ title: "Pebble", text: t("lobby.inviteText"), url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      pushNotice("warn", t("lobby.copyFailed", { code })); // blocked: say the code out loud
    }
  };
  return { invite, copied };
}

export function RoomCodePill({ code }: { code: string }) {
  const t = useT();
  const { invite, copied } = useInvite(code);
  return (
    <button
      type="button"
      onClick={invite}
      aria-label={`${t("lobby.invite")} (${code})`}
      className="flex min-h-11 items-center gap-2.5 rounded-control bg-paper pl-3.5 pr-3 transition hover:ring-2 hover:ring-ink"
    >
      <span className="font-display text-xl leading-none tracking-[0.12em]">{code}</span>
      <span className="flex items-center gap-1.5 border-l border-line pl-2.5 text-sm font-medium">
        <Icon name={copied ? "check" : "share"} size={16} />
        <span aria-live="polite">{copied ? t("lobby.copied") : t("lobby.invite")}</span>
      </span>
    </button>
  );
}
