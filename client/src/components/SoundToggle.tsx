import { playSound, toggleMuted, useAudio } from "@/lib/sound";
import { useT } from "@/lib/useT";
import { IconButton } from "./primitives";

/** One tap to silence everything. The levels are in Settings. */
export function SoundToggle({ className }: { className?: string }) {
  const { muted, volume } = useAudio();
  const t = useT();
  const off = muted || volume === 0;
  return (
    <IconButton
      icon={off ? "mute" : "sound"}
      label={off ? t("common.soundOn") : t("common.soundOff")}
      className={className}
      onClick={() => {
        toggleMuted();
        if (off) playSound("right"); // so you hear that it is back
      }}
    />
  );
}
