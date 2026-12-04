// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useEffect, useState, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import App from "../App";
import * as live from "../app/live";
import { loadSaved, saveGuest, saveHost } from "../app/saved-session";
import { SessionProvider, useActiveSession } from "../app/session-context";
import { createSeededRng } from "../core";
import { LOCS, pid, playingOf } from "../core/testing";
import { I18nProvider } from "../i18n";
import {
  createGuestSession,
  createHostSession,
  createManualClock,
  createMemoryNetwork,
} from "../net";

vi.mock("../app/live", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../app/live")>()),
  resumeSession: vi.fn(),
  hostRoom: vi.fn(),
  joinRoom: vi.fn(),
}));

const ID = "ABCDEF~host-user-001";

// The room screen is a lazy chunk: load it once up front so no test pays for it.
beforeAll(async () => {
  await import("./room/RoomScreen");
}, 30_000);

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// A real host session over the in-memory network, like `resumeSession` returns.
async function hostActive(): Promise<live.ActiveSession> {
  const net = createMemoryNetwork();
  const session = await createHostSession({
    transport: net.createHost(pid(0), "ABCDEF"),
    clock: createManualClock(),
    rng: createSeededRng(1),
    pool: LOCS,
    code: "ABCDEF",
    hostName: "Host",
  });
  return { session, kind: "host", roomId: session.roomId };
}

async function guestActive(name = "Gus") {
  const net = createMemoryNetwork();
  const host = await createHostSession({
    transport: net.createHost(pid(0), "ABCDEF"),
    clock: createManualClock(),
    rng: createSeededRng(1),
    pool: LOCS,
    code: "ABCDEF",
    hostName: "Host",
  });
  const guest = await createGuestSession({
    transport: net.createGuest(pid(1), host.roomId),
    clock: createManualClock(),
    name,
  });
  const active: live.ActiveSession = {
    session: guest,
    kind: "guest",
    roomId: host.roomId,
    guest,
  };
  return { active, host, net };
}

function Begin({
  active,
  children,
}: {
  active: live.ActiveSession;
  children: ReactNode;
}) {
  const { begin } = useActiveSession();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    begin(active);
    setReady(true);
  }, [active, begin]);
  return ready ? children : null;
}

function renderApp(
  path: string,
  opts: { strict?: boolean; active?: live.ActiveSession } = {}
) {
  const tree = (
    <I18nProvider initial="en">
      <SessionProvider>
        <MemoryRouter initialEntries={[path]}>
          {opts.active ? (
            <Begin active={opts.active}>
              <App />
            </Begin>
          ) : (
            <App />
          )}
        </MemoryRouter>
      </SessionProvider>
    </I18nProvider>
  );
  return render(opts.strict ? <StrictMode>{tree}</StrictMode> : tree);
}

describe("the resume banner on the home page", () => {
  it("offers to continue an interrupted room and opens it", async () => {
    saveHost(playingOf(4));
    vi.mocked(live.resumeSession).mockResolvedValue(await hostActive());
    renderApp("/");
    const u = userEvent.setup();

    expect(
      await screen.findByText(/your room ABCDEF is still open/i)
    ).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Room ABCDEF")).toBeTruthy();
    expect(live.resumeSession).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "host" })
    );
  });

  it("describes a guest seat differently", async () => {
    saveGuest(ID, "Gus");
    renderApp("/");
    expect(
      await screen.findByText(/you were playing in room ABCDEF/i)
    ).toBeTruthy();
  });

  it("forgets the game on request", async () => {
    saveHost(playingOf(4));
    renderApp("/");
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Forget it" }));
    expect(screen.queryByText("Unfinished game")).toBeNull();
    expect(loadSaved()).toBeNull();
  });

  it("explains a failed resume and drops the saved game", async () => {
    saveHost(playingOf(4));
    vi.mocked(live.resumeSession).mockRejectedValue(new Error("nope"));
    renderApp("/");
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Continue" }));
    // The banner is gone, but the home page itself still works.
    await waitFor(() => expect(loadSaved()).toBeNull());
    expect(screen.getByRole("button", { name: "HOST GAME" })).toBeTruthy();
  });

  it("is hidden when nothing was saved, and replaced by a way back when a game is live", async () => {
    renderApp("/");
    await screen.findByRole("button", { name: "HOST GAME" });
    expect(screen.queryByText("Unfinished game")).toBeNull();
    cleanup();

    renderApp("/", { active: await hostActive() });
    expect(
      await screen.findByRole("button", { name: "Back to the game" })
    ).toBeTruthy();
  });
});

describe("reloading on the room page", () => {
  it("restores the saved game exactly once, even under StrictMode", async () => {
    saveHost(playingOf(4));
    vi.mocked(live.resumeSession).mockResolvedValue(await hostActive());
    renderApp("/room", { strict: true });
    expect(await screen.findByText("Room ABCDEF")).toBeTruthy();
    expect(live.resumeSession).toHaveBeenCalledTimes(1);
  });

  it("says so while restoring and lets the user back out", async () => {
    saveHost(playingOf(4));
    let release: (a: live.ActiveSession) => void = () => undefined;
    vi.mocked(live.resumeSession).mockReturnValue(
      new Promise((r) => (release = r))
    );
    renderApp("/room");
    expect(
      (await screen.findByRole("status", { name: "" })).textContent
    ).toMatch(/restoring your game/i);

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      await screen.findByRole("button", { name: "HOST GAME" })
    ).toBeTruthy();
    expect(loadSaved()).toBeNull();

    // A late result after cancelling must not resurrect the room.
    const active = await hostActive();
    const close = vi.spyOn(active.session, "close");
    await act(async () => release(active));
    expect(close).toHaveBeenCalled();
    expect(screen.queryByText("Room ABCDEF")).toBeNull();
  });

  it("shows why it failed and clears the saved game", async () => {
    saveHost(playingOf(4));
    vi.mocked(live.resumeSession).mockRejectedValue(new Error("identity"));
    renderApp("/room");
    expect(await screen.findByText(/could not restore the game/i)).toBeTruthy();
    expect(loadSaved()).toBeNull();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Back to start" }));
    expect(
      await screen.findByRole("button", { name: "HOST GAME" })
    ).toBeTruthy();
  });

  it("goes home when there is nothing to restore", async () => {
    renderApp("/room");
    expect(
      await screen.findByRole("button", { name: "HOST GAME" })
    ).toBeTruthy();
    expect(live.resumeSession).not.toHaveBeenCalled();
  });
});

describe("keeping the saved game up to date", () => {
  it("remembers the name the host actually accepted for a guest", async () => {
    const { active, net } = await guestActive("Gus");
    renderApp("/room", { active });
    await act(async () => void (await net.flush()));
    await waitFor(() => expect(loadSaved()?.kind).toBe("guest"));
    expect(loadSaved()).toMatchObject({
      kind: "guest",
      name: "Gus",
      roomId: active.roomId,
    });
  });

  it("forgets it when the host removes the guest", async () => {
    const { active, host, net } = await guestActive();
    renderApp("/room", { active });
    await act(async () => void (await net.flush()));
    await waitFor(() => expect(loadSaved()).not.toBeNull());

    await act(async () => {
      host.send({ type: "kick", target: pid(1) });
      await net.flush();
    });
    await waitFor(() => expect(loadSaved()).toBeNull());
  });

  it("forgets it after an explicit leave", async () => {
    const { active, net } = await guestActive();
    renderApp("/room", { active });
    await act(async () => void (await net.flush()));
    await waitFor(() => expect(loadSaved()).not.toBeNull());

    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /leave/i }));
    const dialog = screen.getByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Leave" }));
    await waitFor(() => expect(loadSaved()).toBeNull());
    expect(
      await screen.findByRole("button", { name: "HOST GAME" })
    ).toBeTruthy();
  });
});

import { within } from "@testing-library/react";

describe("reloading the page", () => {
  it("keeps a host's saved room: closing for the unload is not leaving the game", async () => {
    saveHost(playingOf(4));
    renderApp("/room", { active: await hostActive() });
    expect(await screen.findByText("Room ABCDEF")).toBeTruthy();

    // What the browser does on reload: pagehide closes the session (so the
    // goodbye goes out), which turns its status into "closed".
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
    });
    await waitFor(() => expect(screen.queryByText("Room ABCDEF")).toBeNull());
    expect(loadSaved()?.kind).toBe("host");
  });

  it("keeps a guest's seat too", async () => {
    const { active, net } = await guestActive();
    renderApp("/room", { active });
    await act(async () => void (await net.flush()));
    await waitFor(() => expect(loadSaved()?.kind).toBe("guest"));

    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(loadSaved()?.kind).toBe("guest");
  });
});

describe("SessionProvider.end", () => {
  it("forgets the saved game even if no goodbye from the host ever arrives", async () => {
    saveGuest(ID, "Gus");
    function Leaver() {
      const { end } = useActiveSession();
      return (
        <button type="button" onClick={() => void end()}>
          end now
        </button>
      );
    }
    render(
      <SessionProvider>
        <Leaver />
      </SessionProvider>
    );
    expect(loadSaved()).not.toBeNull();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "end now" }));
    expect(loadSaved()).toBeNull();
  });
});
