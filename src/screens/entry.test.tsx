// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import * as live from "../app/live";
import { SessionProvider } from "../app/session-context";
import { createManualClock, createMemoryNetwork } from "../net";
import { createGuestSession, createHostSession } from "../net";
import { createSeededRng } from "../core";
import { LOCS, pid } from "../core/testing";

vi.mock("../app/live", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../app/live")>()),
  hostRoom: vi.fn(),
  joinRoom: vi.fn(),
}));

const ID = "ABCDEF~9fX2kLm8pQr7vBn3wZy4xT";

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderAt(path: string) {
  return render(
    <SessionProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </SessionProvider>
  );
}

async function fakeHost() {
  const net = createMemoryNetwork();
  const session = await createHostSession({
    transport: net.createHost(pid(0), "ABCDEF"),
    clock: createManualClock(),
    rng: createSeededRng(1),
    pool: LOCS,
    code: "ABCDEF",
    hostName: "Host",
  });
  return { net, session };
}

describe("home", () => {
  it("offers hosting and joining and navigates to them", async () => {
    renderAt("/");
    const u = userEvent.setup();
    expect(screen.getByRole("heading", { name: "SPYFALL" })).toBeTruthy();
    await u.click(screen.getByRole("button", { name: /join game/i }));
    expect(await screen.findByLabelText("invite link")).toBeTruthy();
  });

  it("sends unknown routes to the 404 page", async () => {
    renderAt("/nope");
    expect(await screen.findByRole("button", { name: /home/i })).toBeTruthy();
  });
});

describe("host screen", () => {
  it("rejects a blank name without touching the network", async () => {
    renderAt("/host");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("username"), "   ");
    await u.click(screen.getByRole("button", { name: /create game/i }));
    expect((await screen.findByRole("status")).textContent).toMatch(/1–15/);
    expect(live.hostRoom).not.toHaveBeenCalled();
  });

  it("creates the room, remembers the name and opens the room screen", async () => {
    const { session } = await fakeHost();
    vi.mocked(live.hostRoom).mockResolvedValue({
      session,
      kind: "host",
      roomId: session.roomId,
    });
    renderAt("/host");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("username"), "Sasha");
    await u.click(screen.getByRole("button", { name: /create game/i }));

    expect(await screen.findByText("Room ABCDEF")).toBeTruthy();
    expect(live.hostRoom).toHaveBeenCalledWith("Sasha");
    expect(localStorage.getItem("spyfall:name")).toBe("Sasha");
  });

  it("explains a network failure and lets the user retry", async () => {
    vi.mocked(live.hostRoom).mockRejectedValue(new live.StartError("network"));
    renderAt("/host");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("username"), "Sasha");
    await u.click(screen.getByRole("button", { name: /create game/i }));
    expect((await screen.findByRole("status")).textContent).toMatch(
      /could not reach/i
    );
    expect(
      (
        screen.getByRole("button", {
          name: /create game/i,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
  });

  it("prefills the remembered name", async () => {
    localStorage.setItem("spyfall:name", "Sasha");
    renderAt("/host");
    expect(
      ((await screen.findByLabelText("username")) as HTMLInputElement).value
    ).toBe("Sasha");
  });
});

describe("join screens", () => {
  it("turns a pasted invite link into the name step", async () => {
    renderAt("/join");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("invite link"), "garbage");
    await u.click(screen.getByRole("button", { name: /continue/i }));
    expect((await screen.findByRole("status")).textContent).toMatch(
      /does not look like an invite/i
    );

    await u.clear(screen.getByLabelText("invite link"));
    await u.type(
      screen.getByLabelText("invite link"),
      `https://x.io/spyfall/#/join/${ID}`
    );
    await u.click(screen.getByRole("button", { name: /continue/i }));
    expect(await screen.findByLabelText("username")).toBeTruthy();
  });

  it("shows an error for a broken invite link", async () => {
    renderAt("/join/not-an-invite");
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /not valid/i
    );
    expect(
      screen.getByRole("link", { name: /paste another invite/i })
    ).toBeTruthy();
  });

  it("joins with the chosen name and lands in the room", async () => {
    const { net, session } = await fakeHost();
    const guest = await createGuestSession({
      transport: net.createGuest(pid(1), session.roomId),
      clock: createManualClock(),
      name: "Sasha",
    });
    vi.mocked(live.joinRoom).mockResolvedValue({
      session: guest,
      kind: "guest",
      roomId: session.roomId,
      guest,
    });
    renderAt(`/join/${session.roomId}`);
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("username"), "Sasha");
    await u.click(screen.getByRole("button", { name: /join game/i }));

    await waitFor(() =>
      expect(live.joinRoom).toHaveBeenCalledWith(session.roomId, "Sasha")
    );
    expect(
      await screen.findByText(/looking for the host|room abcdef/i)
    ).toBeTruthy();
  });
});

describe("room route", () => {
  it("sends visitors without a live session back home", async () => {
    renderAt("/room");
    expect(
      await screen.findByRole("button", { name: /host game/i })
    ).toBeTruthy();
  });
});
