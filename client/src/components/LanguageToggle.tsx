import { useStore } from "@/lib/store";
import { LOCALES } from "@/lib/i18n";

/** The player's interface language (not the room's word language). */
export function LanguageToggle() {
  const locale = useStore((s) => s.locale);
  const setLocale = useStore((s) => s.setLocale);
  const next = LOCALES[(LOCALES.indexOf(locale) + 1) % LOCALES.length];
  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      aria-label={next === "fr" ? "Passer en français" : "Switch to English"}
      title={next === "fr" ? "Passer en français" : "Switch to English"}
      className="grid h-11 min-w-11 place-items-center rounded-control px-2 text-sm font-bold uppercase transition hover:bg-ink/8"
    >
      {locale}
    </button>
  );
}
