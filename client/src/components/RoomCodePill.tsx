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
      className="slab flex min-h-10 items-center gap-2.5 pl-3 pr-3 [--bg:var(--c3)] [--shine:12%]"
    >
      <span className="text-2xl leading-none tracking-[0.12em]">{code}</span>
      <span className="flex items-center gap-1.5 border-l-3 border-ink/25 pl-2.5">
        <Icon name={copied ? "check" : "share"} size={16.5} />
        <span aria-live="polite">{copied ? t("lobby.copied") : t("lobby.invite")}</span>
      </span>
    </button>
  );
}
