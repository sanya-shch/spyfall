// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../i18n";
import {
  type SessionSnapshot,
  type SessionStatus,
  initialSnapshot,
} from "../../net";
import { SLOW_AFTER_MS, StatusScreen } from "./StatusScreen";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const snap = (status: SessionStatus): SessionSnapshot => ({
  ...initialSnapshot,
  status,
});

const show = (
  status: SessionStatus,
  onRetry?: () => void,
  locale: "en" | "uk" = "en"
) =>
  render(
    <I18nProvider initial={locale}>
      <StatusScreen
        snapshot={snap(status)}
        guest={undefined}
        onLeave={() => undefined}
        {...(onRetry ? { onRetry } : {})}
      />
    </I18nProvider>
  );

describe("looking for the host", () => {
  it("stays calm at first, then explains and offers another try", () => {
    const retry = vi.fn();
    show("connecting", retry);
    expect(screen.getByText(/looking for the host/i)).toBeTruthy();

    act(() => void vi.advanceTimersByTime(SLOW_AFTER_MS - 1));
    expect(screen.queryByText(/still looking for the host/i)).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();

    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByText(/still looking for the host/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("only mentions the problem when a retry is possible to offer, never a dead end", () => {
    show("joining");
    act(() => void vi.advanceTimersByTime(SLOW_AFTER_MS));
    expect(screen.getByText(/still looking for the host/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    // Cancelling is always possible.
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });

  it("does not nag people who were refused or removed", () => {
    show("kicked", vi.fn());
    act(() => void vi.advanceTimersByTime(10 * SLOW_AFTER_MS));
    expect(screen.queryByText(/still looking/i)).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("speaks Ukrainian too", () => {
    show("connecting", vi.fn(), "uk");
    act(() => void vi.advanceTimersByTime(SLOW_AFTER_MS));
    expect(screen.getByText(/хоста досі не знайдено/i)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Спробувати ще раз" })
    ).toBeTruthy();
  });
});
