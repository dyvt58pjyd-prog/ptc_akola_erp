import { Languages } from "lucide-react";
import { setLocale } from "@/app/actions/locale";
import { LOCALES, type Locale, phrase } from "@/lib/i18n";

/**
 * Two-button language switch. It posts a server action so the language is applied
 * while the page renders — no client bundle, no flash of the wrong language.
 */
export default function LocaleSwitcher({
  locale,
  showLabel = false,
}: {
  locale: Locale;
  showLabel?: boolean;
}) {
  return (
    <form action={setLocale} className="locale-switch" aria-label={phrase(locale, "Language")}>
      {showLabel && (
        <span className="locale-label">
          <Languages size={13} /> {phrase(locale, "Language")}
        </span>
      )}
      {LOCALES.map((option) => (
        <button
          key={option.code}
          type="submit"
          name="locale"
          value={option.code}
          className={locale === option.code ? "locale-option active" : "locale-option"}
          aria-current={locale === option.code ? "true" : undefined}
          lang={option.lang}
        >
          {option.label}
        </button>
      ))}
    </form>
  );
}
