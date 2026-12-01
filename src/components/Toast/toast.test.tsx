// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useContext } from "react";

import { ToastContext, ToastProvider, type ToastOptions } from ".";

function Trigger({ options }: { options: ToastOptions }) {
  const { setToast } = useContext(ToastContext);
  return (
    <button type="button" onClick={() => setToast(options)}>
      go
    </button>
  );
}

const show = (options: ToastOptions) => {
  render(
    <ToastProvider>
      <Trigger options={options} />
    </ToastProvider>
  );
  fireEvent.click(screen.getByText("go"));
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Toast", () => {
  it("announces the message through a polite live region that is always mounted", () => {
    render(
      <ToastProvider>
        <p>app</p>
      </ToastProvider>
    );
    const region = screen.getByRole("status");
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(region.textContent).toBe("");

    cleanup();
    show({ message: "Saved" });
    expect(screen.getByRole("status").textContent).toContain("Saved");
  });

  it("goes away by itself after autoClose", () => {
    show({ message: "Bye", autoClose: 3000 });
    expect(screen.getByText("Bye")).toBeTruthy();
    act(() => void vi.advanceTimersByTime(2999));
    expect(screen.queryByText("Bye")).not.toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.queryByText("Bye")).toBeNull();
  });

  it("waits while hovered and carries on with the time that was left", () => {
    show({ message: "Read me", autoClose: 3000 });
    act(() => void vi.advanceTimersByTime(2000));
    const toast = screen.getByText("Read me").closest(".toast") as HTMLElement;

    fireEvent.mouseEnter(toast);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.queryByText("Read me")).not.toBeNull();

    fireEvent.mouseLeave(toast);
    act(() => void vi.advanceTimersByTime(999));
    expect(screen.queryByText("Read me")).not.toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.queryByText("Read me")).toBeNull();
  });

  it("also waits while a control inside has keyboard focus", () => {
    show({ message: "Focus", autoClose: 1000 });
    const close = screen.getByRole("button", { name: "Close" });
    fireEvent.focus(close);
    act(() => void vi.advanceTimersByTime(10_000));
    expect(screen.queryByText("Focus")).not.toBeNull();
  });

  it("has a real close button", () => {
    show({ message: "Dismiss me" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Dismiss me")).toBeNull();
  });

  it("shows at most four toasts, dropping the oldest", () => {
    function Many() {
      const { setToast } = useContext(ToastContext);
      return (
        <button
          type="button"
          onClick={() => {
            for (let i = 1; i <= 6; i++) setToast({ message: `m${i}` });
          }}
        >
          go
        </button>
      );
    }
    render(
      <ToastProvider>
        <Many />
      </ToastProvider>
    );
    fireEvent.click(screen.getByText("go"));
    const shown = [...document.querySelectorAll(".toast p")].map(
      (p) => p.textContent
    );
    expect(shown).toEqual(["m3", "m4", "m5", "m6"]);
  });

  it("tags the type for styling", () => {
    show({ message: "Oops", type: "danger" });
    expect(
      screen.getByText("Oops").closest(".toast")?.getAttribute("data-type")
    ).toBe("danger");
  });
});
