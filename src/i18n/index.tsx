import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { type Entry, type MessageKey, en } from "./en";
import { placesUk } from "./places";
import { uk } from "./uk";

export type { MessageKey } from "./en";

export const LOCALES = ["en", "uk"] as const;
export type Locale = (typeof LOCALES)[number];

const catalogs: Record<Locale, Record<MessageKey, Entry>> = { en, uk };
const STORAGE_KEY = "spyfall:lang";

export type Params = Readonly<Record<string, string | number>>;
export type Translate = (key: MessageKey, params?: Params) => string;

const isLocale = (value: unknown): value is Locale =>
  typeof value === "string" && (LOCALES as readonly string[]).includes(value);

/** Saved choice first, then the browser's languages, then English. */
export function detectLocale(
  stored: string | null,
  languages: readonly string[]
): Locale {
  if (isLocale(stored)) return stored;
  for (const language of languages) {
    const base = language.toLowerCase().split("-")[0];
    if (isLocale(base)) return base;
  }
  return "en";
}

function interpolate(template: string, params?: Params): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params && name in params ? String(params[name]) : match
  );
}

export function createTranslator(locale: Locale): Translate {
  const rules = new Intl.PluralRules(locale);
  const catalog = catalogs[locale];
  return (key, params) => {
    const entry = catalog[key];
    if (typeof entry === "string") return interpolate(entry, params);
    const count = Number(params?.count ?? 0);
    // Some languages also have "zero"/"two" forms; ours fall back to `other`.
    const forms: Readonly<Record<string, string | undefined>> = entry;
    const form = forms[rules.select(count)] ?? entry.other;
    return interpolate(form, params);
  };
}

export interface I18n {
  readonly locale: Locale;
  readonly t: Translate;
  /** Display name of a location; the wire only carries the English one. */
  readonly place: (id: string, fallback: string) => string;
  readonly setLocale: (locale: Locale) => void;
}

const build = (locale: Locale, setLocale: (l: Locale) => void): I18n => ({
  locale,
  t: createTranslator(locale),
  place: (id, fallback) =>
    locale === "uk" ? (placesUk[id] ?? fallback) : fallback,
  setLocale,
});

/** Without a provider (tests, isolated components) everything is English. */
const I18nContext = createContext<I18n>(build("en", () => undefined));

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function I18nProvider({
  children,
  initial,
}: {
  children: ReactNode;
  /** Forces a language (tests); otherwise detected from storage and the browser. */
  initial?: Locale;
}) {
  const [locale, setLocaleState] = useState<Locale>(
    () => initial ?? detectLocale(readStored(), navigator.languages ?? [])
  );

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(() => build(locale, setLocale), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = (): I18n => useContext(I18nContext);
