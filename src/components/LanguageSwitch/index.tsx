import { LOCALES, type Locale, useI18n } from "../../i18n";

import "./style.css";

const LABELS: Record<Locale, string> = { en: "EN", uk: "UA" };

/** Two-state language toggle, always reachable in the top corner. */
export function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n();
  return (
    <header>
      <div className="lang-switch" role="group" aria-label={t("lang.label")}>
        {LOCALES.map((code) => (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={locale === code}
            onClick={() => setLocale(code)}
          >
            {LABELS[code]}
          </button>
        ))}
      </div>
    </header>
  );
}
