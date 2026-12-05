// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useWakeLock } from "./wake-lock";

function fakeSentinel() {
  const listeners: (() => void)[] = [];
  return {
    release: vi.fn(() => Promise.resolve()),
    addEventListener: (_type: string, listener: () => void) => {
      listeners.push(listener);
    },
    fire: () => listeners.forEach((listener) => listener()),
  };
}

function install(request: () => Promise<unknown>) {
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: { request },
  });
}

const setVisibility = (state: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
};

afterEach(() => {
  Reflect.deleteProperty(navigator, "wakeLock");
  setVisibility("visible");
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("useWakeLock", () => {
  it("holds the lock while mounted and releases it on unmount", async () => {
    const sentinel = fakeSentinel();
    const request = vi.fn(() => Promise.resolve(sentinel));
    install(request);
    const { unmount } = renderHook(() => useWakeLock());
    await flush();
    expect(request).toHaveBeenCalledWith("screen");

    unmount();
    expect(sentinel.release).toHaveBeenCalled();
  });

  it("asks again after the browser dropped the lock", async () => {
    const first = fakeSentinel();
    const second = fakeSentinel();
    const request = vi
      .fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);
    install(request);
    renderHook(() => useWakeLock());
    await flush();

    setVisibility("hidden");
    first.fire();
    setVisibility("visible");
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does not ask while hidden or twice at once", async () => {
    const request = vi.fn(() => Promise.resolve(fakeSentinel()));
    install(request);
    setVisibility("hidden");
    renderHook(() => useWakeLock());
    await flush();
    expect(request).not.toHaveBeenCalled();

    setVisibility("visible");
    setVisibility("visible");
    await flush();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("copes with a refusal and with browsers that lack the API", async () => {
    install(() => Promise.reject(new Error("denied")));
    expect(() => renderHook(() => useWakeLock())).not.toThrow();
    await flush();

    Reflect.deleteProperty(navigator, "wakeLock");
    expect(() => renderHook(() => useWakeLock())).not.toThrow();
  });
});
