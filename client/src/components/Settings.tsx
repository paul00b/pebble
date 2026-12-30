import { MAX_LEVEL, playSound, setMusic, setVolume, useAudio } from "@/lib/sound";
import { LOCALES, type Locale } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";
import { PALETTES, PALETTE_IDS, setPalette, usePalette, type PaletteId } from "@/pixel/palette";
import { Icon } from "./Icon";
import { Level, Segmented, cx } from "./primitives";

/** What each player sets for themselves, on this device: sound, colours, language.
 *  The same panel at home, in the lobby and in the menu of every game. */
export function Settings() {
  const t = useT();
  const { volume, music, muted } = useAudio();
  const palette = usePalette();
  const locale = useStore((s) => s.locale);
  const setLocale = useStore((s) => s.setLocale);

  return (
    <div className="flex flex-col gap-5">
      <Level
        label={t("prefs.volume")}
        icon={muted || volume === 0 ? "mute" : "sound"}
        value={volume}
        max={MAX_LEVEL}
        off={muted}
        onChange={(v) => {
          setVolume(v);
          playSound("spirit", { n: v });
        }}
      />
      <Level label={t("prefs.music")} icon="music" value={music} max={MAX_LEVEL} off={muted || volume === 0} onChange={setMusic} />

      <div>
        <p className="mb-2">{t("prefs.palette")}</p>
        <div role="radiogroup" aria-label={t("prefs.palette")} className="grid grid-cols-2 gap-3 px-1">
          {PALETTE_IDS.map((id) => <Swatch key={id} id={id} on={id === palette} />)}
        </div>
      </div>

      <div>
        <p className="mb-2">{t("prefs.language")}</p>
        <Segmented
          label={t("prefs.language")}
          value={locale}
          onChange={(l: Locale) => setLocale(l)}
          options={LOCALES.map((l) => ({ value: l, label: l === "fr" ? "Français" : "English" }))}
        />
      </div>
    </div>
  );
}

/** A palette shown as a tiny night: sky, moon, hills, fire. */
function Swatch({ id, on }: { id: PaletteId; on: boolean }) {
  const t = useT();
  const c = PALETTES[id];
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={() => {
        setPalette(id);
        playSound("land", { k: 0.8 });
      }}
      className={cx("block bg-night text-left outline-3", on ? "outline-hot" : "outline-ink/25 hover:outline-ink/70")}
    >
      <svg viewBox="0 0 48 20" className="block w-full" shapeRendering="crispEdges" aria-hidden>
        <path d="M0 0h48v20H0z" fill={c[1]} />
        <path d="M0 9h6V7h6V5h5v3h7v2h9V7h6v2h9v11H0z" fill={c[2]} />
        <path d="M0 13h12v-1h20v1h16v7H0z" fill={c[3]} />
        <path d="M35 2h5v1h1v4h-1v1h-5V7h-1V3h1z" fill={c[5]} />
        <path d="M34 3h1v4h-1zM7 3h1v1H7zM27 2h1v1h-1zM20 4h1v1h-1z" fill={c[4]} />
        <path d="M21 17h7v1h-7z" fill={c[0]} />
        <path d="M22 13h5v4h-5z" fill={c[7]} />
        <path d="M23 11h3v5h-3z" fill={c[8]} />
        <path d="M24 13h1v3h-1z" fill={c[5]} />
      </svg>
      <span className="flex min-h-9 items-center justify-between px-2.5 leading-none">
        {t(`palette.${id}`)}
        {on && <Icon name="check" size={16.5} className="text-hot" />}
      </span>
    </button>
  );
}
