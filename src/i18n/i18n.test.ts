import { describe, expect, it } from "vitest";

import locations from "../constants/locations";
import { GAME_ERRORS } from "../core";
import { type MessageKey, en } from "./en";
import { LOCALES, createTranslator, detectLocale } from "./index";
import { placesUk } from "./places";
import { uk } from "./uk";

const catalogs = { en, uk } as const;
const entries = (catalog: Record<string, unknown>) =>
  Object.entries(catalog) as [string, string | Record<string, string>][];
const forms = (value: string | Record<string, string>) =>
  typeof value === "string" ? [value] : Object.values(value);
const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("catalogs", () => {
  it("define exactly the same keys in every language", () => {
    expect(Object.keys(uk).sort()).toEqual(Object.keys(en).sort());
  });

  it("have no empty messages", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of entries(catalogs[locale])) {
        for (const text of forms(value)) {
          expect(text.trim(), `${locale}:${key}`).not.toBe("");
        }
      }
    }
  });

  it("use the same placeholders in every language", () => {
    for (const [key, enValue] of entries(en)) {
      const expected = [...new Set(forms(enValue).flatMap(placeholders))];
      for (const text of forms(uk[key as MessageKey] as string)) {
        const actual = [...new Set(placeholders(text))];
        // A plural form may drop {count} ("one" = "a spy"), but never add or rename.
        for (const name of actual) {
          expect(expected, `uk:${key} uses {${name}}`).toContain(name);
        }
      }
    }
  });

  it("give plural messages every form their language needs", () => {
    for (const [key, value] of entries(uk)) {
      if (typeof value === "string") continue;
      expect(Object.keys(value), `uk:${key}`).toEqual(
        expect.arrayContaining(["one", "few", "many", "other"])
      );
    }
    for (const [key, value] of entries(en)) {
      if (typeof value === "string") continue;
      expect(Object.keys(value), `en:${key}`).toEqual(
        expect.arrayContaining(["one", "other"])
      );
    }
  });

  it("explain every game error", () => {
    for (const locale of LOCALES) {
      const t = createTranslator(locale);
      for (const code of GAME_ERRORS) {
        expect(t(`error.${code}`).length, `${locale}:${code}`).toBeGreaterThan(
          5
        );
      }
    }
  });

  it("translate every location", () => {
    const ids = locations.map((l: { id: string }) => l.id).sort();
    expect(Object.keys(placesUk).sort()).toEqual(ids);
    for (const title of Object.values(placesUk))
      expect(title.trim()).not.toBe("");
  });
});

describe("translator", () => {
  it("interpolates and leaves unknown placeholders visible", () => {
    const t = createTranslator("en");
    expect(t("room.code", { code: "ABCDEF" })).toBe("Room ABCDEF");
    expect(t("room.code")).toBe("Room {code}");
  });

  it("does not treat user text as a template", () => {
    const t = createTranslator("en");
    expect(t("toast.joined", { name: "{code} $& \\1" })).toBe(
      "{code} $& \\1 joined."
    );
  });

  it("pluralises English", () => {
    const t = createTranslator("en");
    expect(t("players.points", { count: 1 })).toBe("1 point");
    expect(t("players.points", { count: 0 })).toBe("0 points");
    expect(t("players.points", { count: 5 })).toBe("5 points");
  });

  it("pluralises Ukrainian with its three forms", () => {
    const t = createTranslator("uk");
    const points = (count: number) => t("players.points", { count });
    expect(points(1)).toBe("1 очко");
    expect(points(2)).toBe("2 очка");
    expect(points(4)).toBe("4 очка");
    expect(points(5)).toBe("5 очок");
    expect(points(11)).toBe("11 очок");
    expect(points(14)).toBe("14 очок");
    expect(points(21)).toBe("21 очко");
    expect(points(22)).toBe("22 очка");
    expect(points(25)).toBe("25 очок");
    expect(points(0)).toBe("0 очок");
  });

  it("builds composed sentences in each language", () => {
    const summary = (locale: "en" | "uk", spies: number, minutes: number) => {
      const t = createTranslator(locale);
      return t("settings.summary", {
        spies: t("settings.spyCount", { count: spies }),
        minutes: t("settings.minutes", { count: minutes }),
      });
    };
    expect(summary("en", 1, 10)).toBe("1 spy, 10 minutes per round");
    expect(summary("uk", 2, 5)).toBe("2 шпигуни, 5 хвилин на раунд");
    expect(summary("uk", 1, 21)).toBe("1 шпигун, 21 хвилина на раунд");
  });
});

describe("detectLocale", () => {
  it("prefers the saved choice", () => {
    expect(detectLocale("uk", ["en-US"])).toBe("uk");
    expect(detectLocale("en", ["uk-UA"])).toBe("en");
  });

  it("falls back to the browser languages, then English", () => {
    expect(detectLocale(null, ["uk-UA", "en"])).toBe("uk");
    expect(detectLocale(null, ["de-DE", "uk"])).toBe("uk");
    expect(detectLocale(null, ["de-DE"])).toBe("en");
    expect(detectLocale(null, [])).toBe("en");
  });

  it("ignores a corrupted saved value", () => {
    expect(detectLocale("fr", ["uk"])).toBe("uk");
    expect(detectLocale("", [])).toBe("en");
  });
});
