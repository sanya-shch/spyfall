// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { contrastRatio } from "../app/color";
import { I18nProvider } from "../i18n";
import { SessionProvider } from "../app/session-context";
import GradientButton from "./GradientButton";
import { Modal } from "./Modal";

afterEach(cleanup);

const at = (path: string) =>
  render(
    <I18nProvider initial="en">
      <SessionProvider>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </SessionProvider>
    </I18nProvider>
  );

describe("gradient buttons", () => {
  it("keep white text readable whatever colours the caller picks", () => {
    for (const [a, b] of [
      ["#0162c8", "#55e7fc"],
      ["#755bea", "#ff72c0"],
      ["#f06966", "#ca3e47"],
    ] as const) {
      render(
        <GradientButton colorOne={a} colorTwo={b}>
          label
        </GradientButton>
      );
      const style = screen.getByRole("button", { name: "label" }).style;
      for (const prop of ["--crlOne", "--crlTwo"]) {
        const colour = style.getPropertyValue(prop);
        expect(
          contrastRatio("#ffffff", colour),
          `${a}/${b} ${prop}=${colour}`
        ).toBeGreaterThanOrEqual(4.5);
      }
      cleanup();
    }
  });
});

describe("modal focus", () => {
  it("does not hand focus to a decisive button, so a stray Enter does nothing", () => {
    const onVote = vi.fn();
    render(
      <Modal open title="Vote">
        <button onClick={onVote}>Spy</button>
        <button>Not a spy</button>
      </Modal>
    );
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).toBe(dialog);
    expect(document.activeElement).not.toBe(
      screen.getByRole("button", { name: "Spy" })
    );
  });
});

describe("page structure", () => {
  it("gives every screen one main landmark and puts the language switch in a banner", async () => {
    for (const path of [
      "/",
      "/host",
      "/join",
      "/join/ABCDEF~9fX2kLm8pQr7vBn3wZy4xT",
    ]) {
      at(path);
      expect(await screen.findAllByRole("main"), path).toHaveLength(1);
      expect(
        within(screen.getByRole("banner")).getByRole("group", {
          name: "Language",
        })
      ).toBeTruthy();
      cleanup();
    }
  });

  it("makes the title on entry screens a single button that goes home", async () => {
    at("/host");
    const heading = await screen.findByRole("heading", { level: 1 });
    const buttons = within(heading).getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.textContent).toBe("SPYFALL");
    expect(buttons[0]?.className).toBe("");

    await userEvent.setup().click(buttons[0] as HTMLElement);
    expect(
      await screen.findByRole("button", { name: "HOST GAME" })
    ).toBeTruthy();
  });

  it("renders the wallpaper on the very first render of the home page", () => {
    const { container } = at("/");
    expect(
      container.querySelectorAll(".home .bg-track svg").length
    ).toBeGreaterThan(100);
  });
});

describe("404 page", () => {
  it("has one real heading and hides the decorative repetitions from assistive tech", async () => {
    at("/definitely-not-a-page");
    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toContain("Page not found");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    // The 19 animated "404 Not Found" lines are not exposed one by one.
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Go To Home" })).toBeTruthy();
  });
});
