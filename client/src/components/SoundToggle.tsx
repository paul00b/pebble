import { playSound, toggleMuted, useMuted } from "@/lib/sound";
import { useT } from "@/lib/useT";
import { IconButton } from "./primitives";

export function SoundToggle({ className }: { className?: string }) {
  const muted = useMuted();
  const t = useT();
  return (
    <IconButton
      icon={muted ? "mute" : "sound"}
      label={muted ? t("common.soundOn") : t("common.soundOff")}
      className={className}
      onClick={() => {
        toggleMuted();
        if (muted) playSound("right"); // audible confirmation when turning back on
      }}
    />
  );
}
