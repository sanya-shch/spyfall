// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { SessionProvider } from "../app/session-context";
import { I18nProvider, useI18n } from "../i18n";
import { ErrorBoundary } from "./ErrorBoundary";
import { LanguageSwitch } from "./LanguageSwitch";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = "en";
});
afterEach(cleanup);

const at = (path: string, initial?: "en" | "uk") =>
  render(
    <I18nProvider {...(initial ? { initial } : {})}>
      <SessionProvider>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </SessionProvider>
    </I18nProvider>
  );

describe("language switch", () => {
  it("switches the whole UI, the <html lang> and remembers the choice", async () => {
    at("/", "en");
    const u = userEvent.setup();
    expect(
      await screen.findByRole("button", { name: "HOST GAME" })
    ).toBeTruthy();

    await u.click(screen.getByRole("button", { name: "UA" }));
    expect(screen.getByRole("button", { name: "СТВОРИТИ ГРУ" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "UA" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(document.documentElement.lang).toBe("uk");
    expect(localStorage.getItem("spyfall:lang")).toBe("uk");

    await u.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByRole("button", { name: "HOST GAME" })).toBeTruthy();
    expect(document.documentElement.lang).toBe("en");
  });

  it("starts in the saved language", async () => {
    localStorage.setItem("spyfall:lang", "uk");
    at("/");
    expect(
      await screen.findByRole("button", { name: "ПРИЄДНАТИСЯ" })
    ).toBeTruthy();
  });

  it("is labelled for assistive tech", () => {
    render(
      <I18nProvider initial="uk">
        <LanguageSwitch />
      </I18nProvider>
    );
    expect(screen.getByRole("group", { name: "Мова" })).toBeTruthy();
  });

  it("translates the entry screens", async () => {
    at("/join", "uk");
    expect(await screen.findByLabelText("запрошення")).toBeTruthy();
    expect(screen.getByRole("button", { name: /далі/i })).toBeTruthy();
    cleanup();
    at("/join/nope", "uk");
    expect((await screen.findByRole("alert")).textContent).toMatch(/недійсне/);
  });
});

describe("location names", () => {
  function Place({ id }: { id: string }) {
    const { place } = useI18n();
    return <span data-testid="p">{place(id, "Fallback")}</span>;
  }

  it("shows Ukrainian names, falling back to the wire title", () => {
    const { rerender } = render(
      <I18nProvider initial="uk">
        <Place id="beach" />
      </I18nProvider>
    );
    expect(screen.getByTestId("p").textContent).toBe("Пляж");
    rerender(
      <I18nProvider initial="uk">
        <Place id="unknown-place" />
      </I18nProvider>
    );
    expect(screen.getByTestId("p").textContent).toBe("Fallback");
  });

  it("leaves English titles alone", () => {
    render(
      <I18nProvider initial="en">
        <Place id="beach" />
      </I18nProvider>
    );
    expect(screen.getByTestId("p").textContent).toBe("Fallback");
  });
});

describe("ErrorBoundary", () => {
  function Boom(): never {
    throw new Error("render failure");
  }

  it("shows a way out instead of a blank page", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // React rethrows a render error as a window error event, which jsdom would
    // print as an uncaught exception even though the boundary handles it.
    const swallow = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener("error", swallow);
    render(
      <ErrorBoundary title="Oops" action="Reload">
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.getByRole("alert").textContent).toContain("Oops");
    expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
    expect(log).toHaveBeenCalled();
    window.removeEventListener("error", swallow);
    log.mockRestore();
  });

  it("renders children when nothing fails", () => {
    render(
      <ErrorBoundary title="Oops" action="Reload">
        <p>fine</p>
      </ErrorBoundary>
    );
    expect(screen.getByText("fine")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("sound toggle", () => {
  it("turns sounds off and on, remembers it and is labelled", async () => {
    at("/", "en");
    const u = userEvent.setup();
    const toggle = await screen.findByRole("button", {
      name: "Sounds and vibration",
    });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");

    await u.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(localStorage.getItem("spyfall:feedback")).toBe("off");

    await u.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("spyfall:feedback")).toBe("on");
  });
});
