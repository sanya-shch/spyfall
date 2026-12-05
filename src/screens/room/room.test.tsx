// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildInviteUrl } from "../../app/invite";
import type { ActiveSession } from "../../app/live";
import { ToastContext } from "../../components/Toast";
import { createSeededRng } from "../../core";
import { LOCS, pid } from "../../core/testing";
import {
  type GuestSession,
  type HostSession,
  createGuestSession,
  createHostSession,
  createManualClock,
  createMemoryNetwork,
} from "../../net";
import { I18nProvider } from "../../i18n";
import { Room } from "./Room";

const HOST = pid(0);
afterEach(cleanup);

async function setup(guestCount: number) {
  const net = createMemoryNetwork();
  const clock = createManualClock();
  const host = await createHostSession({
    transport: net.createHost(HOST, "ABCDEF"),
    clock,
    rng: createSeededRng(11),
    pool: LOCS,
    code: "ABCDEF",
    hostName: "Host",
  });
  const guests = new Map<string, GuestSession>();
  const addGuest = async (n: number, name = `Player ${n}`) => {
    const guest = await createGuestSession({
      transport: net.createGuest(pid(n), host.roomId),
      clock: createManualClock(clock.now()),
      name,
    });
    guests.set(pid(n), guest);
    return guest;
  };
  for (let n = 1; n <= guestCount; n++) await addGuest(n);
  const settle = () => act(async () => void (await net.flush()));
  await settle();

  const toast = vi.fn();
  const active = (id: string): ActiveSession => {
    if (id === HOST) {
      return { session: host, kind: "host", roomId: host.roomId };
    }
    const guest = guests.get(id) as GuestSession;
    return { session: guest, kind: "guest", roomId: host.roomId, guest };
  };
  const renderAs = (
    id: string,
    onLeave = vi.fn(),
    locale: "en" | "uk" = "en"
  ) => {
    render(
      <I18nProvider initial={locale}>
        <ToastContext.Provider value={{ setToast: toast }}>
          <Room active={active(id)} onLeave={onLeave} />
        </ToastContext.Provider>
      </I18nProvider>
    );
    return onLeave;
  };
  const state = () => {
    const s = (host as HostSession).getAuthoritativeState();
    return s;
  };
  const round = () => {
    const s = state();
    if (s.stage.phase === "lobby") throw new Error("no round");
    return s.stage.round;
  };
  // Runs `fn` (a non-UI action) and lets the network settle.
  const act2 = (fn: () => void) =>
    act(async () => {
      fn();
      await net.flush();
    });
  return {
    net,
    clock,
    host,
    guests,
    addGuest,
    settle,
    renderAs,
    state,
    round,
    toast,
    act2,
    active,
  };
}

const user = () => userEvent.setup();

describe("lobby", () => {
  it("lets the host start only when enough players are in", async () => {
    const s = await setup(1);
    s.renderAs(HOST);

    const start = screen.getByRole("button", {
      name: /start game/i,
    }) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    expect(screen.getByText(/need 1 more player to begin/i)).toBeTruthy();

    await act(async () => void (await s.addGuest(2)));
    await s.settle();
    expect(
      (screen.getByRole("button", { name: /start game/i }) as HTMLButtonElement)
        .disabled
    ).toBe(false);
    expect(screen.queryByText(/more player/i)).toBeNull();
  });

  it("shows the invite link and the players with the host marked", async () => {
    const s = await setup(2);
    s.renderAs(HOST);
    const invite = screen.getByLabelText("Invite link") as HTMLInputElement;
    expect(invite.value).toBe(buildInviteUrl(s.host.roomId));

    const players = screen.getByRole("region", { name: "Players" });
    expect(within(players).getAllByRole("listitem")).toHaveLength(3);
    expect(within(players).getByText("host")).toBeTruthy();
    expect(within(players).getByText(/Host/)).toBeTruthy();
    expect(within(players).getByText("(you)")).toBeTruthy();
  });

  it("gives guests no controls, only a waiting message", async () => {
    const s = await setup(2);
    s.renderAs(pid(1));
    expect(screen.queryByRole("button", { name: /start game/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /kick/i })).toBeNull();
    expect(screen.getByText(/waiting for the host to start/i)).toBeTruthy();
    expect(screen.getByText(/1 spy, 10 minutes per round/i)).toBeTruthy();
  });

  it("changes settings for everyone through the host", async () => {
    const s = await setup(1);
    s.renderAs(HOST);
    await user().click(screen.getByRole("radio", { name: "2" }));
    await s.settle();
    expect(s.state().settings.spyCount).toBe(2);
    expect(screen.getByText(/minimum 5 players/i)).toBeTruthy();
  });

  it("lets the host step the round length one minute at a time", async () => {
    const s = await setup(1);
    s.renderAs(HOST);
    const u = user();
    await u.click(screen.getByRole("button", { name: "Shorter round" }));
    await s.settle();
    expect(s.state().settings.roundMs).toBe(9 * 60_000);
    expect(screen.getByText("9 min")).toBeTruthy();

    for (let i = 0; i < 12; i += 1) {
      await u.click(screen.getByRole("button", { name: "Shorter round" }));
      await s.settle();
    }
    expect(s.state().settings.roundMs).toBe(60_000);
    expect(
      (
        screen.getByRole("button", {
          name: "Shorter round",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });

  it("kicks a player after confirmation", async () => {
    const s = await setup(2);
    s.renderAs(HOST);
    const u = user();
    const row = screen.getByText("Player 2").closest("li") as HTMLElement;
    await u.click(within(row).getByRole("button", { name: "Kick" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/kick player 2\?/i)).toBeTruthy();
    await u.click(within(dialog).getByRole("button", { name: "Kick player" }));
    await s.settle();
    expect(s.state().players.map((p) => p.name)).toEqual(["Host", "Player 1"]);
    expect(s.state().banned).toEqual([pid(2)]);
  });
});

describe("a running round", () => {
  async function started() {
    const s = await setup(3);
    await s.act2(() => s.host.send({ type: "startRound" }));
    const r = s.round();
    const spy = r.spyIds[0] as string;
    const civilians = r.participants.filter((id) => id !== spy);
    return { s, r, spy, civilians };
  }

  it("shows civilians the location and the spy only the spy card", async () => {
    const { s, r, spy, civilians } = await started();
    s.renderAs(civilians[0] as string);
    expect(screen.getAllByText(r.location.title).length).toBeGreaterThan(0);
    expect(screen.queryByText(/you are the spy/i)).toBeNull();
    expect(screen.getByRole("timer").textContent).toContain("10:00");
    cleanup();

    s.renderAs(spy);
    expect(screen.getByText(/you are the spy/i)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /guess the location/i })
    ).toBeTruthy();
    // The location title only appears in the shared list of candidates.
    const card = document.querySelector(".game-card") as HTMLElement;
    expect(within(card).queryByText(r.location.title)).toBeNull();
  });

  it("keeps crossed-off players across state updates (v1 reset them)", async () => {
    const { s, civilians } = await started();
    const me = civilians[0] as string;
    const other = civilians[1] as string;
    s.renderAs(me);
    const otherName = s.state().players.find((p) => p.id === other)
      ?.name as string;

    const button = () => screen.getByRole("button", { name: otherName });
    await user().click(button());
    expect(button().getAttribute("aria-pressed")).toBe("true");

    // Unrelated updates arrive: someone drops and returns (presence only)...
    const third = civilians[2] as string;
    s.net.disconnect(third);
    await s.settle();
    s.net.reconnect(third);
    await s.settle();
    expect(button().getAttribute("aria-pressed")).toBe("true");

    // ...and someone joins, which is a real state change (new `rev`).
    const rev = s.state().rev;
    await act(async () => void (await s.addGuest(9, "Latecomer")));
    await s.settle();
    expect(s.state().rev).toBeGreaterThan(rev);
    expect(button().getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps the spy's crossed-off locations until the next round", async () => {
    const { s, r, spy } = await started();
    s.renderAs(spy);
    const wrong = r.locationList.find((l) => l.id !== r.location.id)
      ?.title as string;
    const grid = screen.getByRole("list", { name: "Possible locations" });
    const place = () => within(grid).getByRole("button", { name: wrong });
    await user().click(place());
    expect(place().getAttribute("aria-pressed")).toBe("true");

    await act(async () => void (await s.addGuest(9, "Latecomer")));
    await s.settle();
    expect(place().getAttribute("aria-pressed")).toBe("true");
  });

  it("only civilians can put someone to the vote", async () => {
    const { s, spy, civilians } = await started();
    s.renderAs(spy);
    expect(
      screen.queryAllByRole("button", { name: "Put to vote" })
    ).toHaveLength(0);
    cleanup();

    s.renderAs(civilians[0] as string);
    // Everyone except yourself, so three buttons at a table of four.
    expect(screen.getAllByRole("button", { name: "Put to vote" })).toHaveLength(
      3
    );
  });

  it("civilians cannot cross off locations", async () => {
    const { s, civilians } = await started();
    s.renderAs(civilians[0] as string);
    const grid = screen.getByRole("list", { name: "Possible locations" });
    expect(within(grid).queryAllByRole("button")).toHaveLength(0);
  });

  it("lets the spy guess the location through a confirmation step", async () => {
    const { s, r, spy } = await started();
    s.renderAs(spy);
    const u = user();
    await u.click(screen.getByRole("button", { name: /guess the location/i }));
    const dialog = screen.getByRole("dialog", { name: "Where are we?" });
    await u.click(
      within(dialog).getByRole("button", { name: r.location.title })
    );
    expect(
      within(dialog).getByText(new RegExp(`Guess “${r.location.title}”`))
    ).toBeTruthy();
    await u.click(within(dialog).getByRole("button", { name: "Yes, guess" }));
    await s.settle();

    expect(s.state().lastRound?.end.kind).toBe("spyGuessedRight");
    expect(screen.getByRole("region", { name: "Last round" })).toBeTruthy();
    expect(s.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("guessed the location"),
      })
    );
  });

  it("walks a vote from accusation to result", async () => {
    const { s, spy, civilians } = await started();
    const accuser = civilians[0] as string;
    s.renderAs(accuser);
    const u = user();
    const spyName = s.state().players.find((p) => p.id === spy)?.name as string;

    const row = screen.getByText(spyName).closest("li") as HTMLElement;
    await u.click(within(row).getByRole("button", { name: "Put to vote" }));
    await u.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Put to vote",
      })
    );
    await s.settle();

    const dialog = screen.getByRole("dialog", {
      name: `Is ${spyName} the spy?`,
    });
    expect(
      screen.getByRole("timer", { name: "Time left to vote" }).textContent
    ).toContain("1:00");
    await u.click(within(dialog).getByRole("button", { name: "Spy" }));
    await s.settle();
    expect(within(dialog).getByText(/you voted “spy”/i)).toBeTruthy();

    // The rest of the table votes; the round ends and the dialog goes away.
    for (const id of civilians.slice(1)) {
      await s.act2(() =>
        (id === HOST ? s.host : (s.guests.get(id) as GuestSession)).send({
          type: "castVote",
          ballot: "spy",
        })
      );
    }
    expect(s.state().lastRound?.end.kind).toBe("voteCaughtSpy");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("region", { name: "Last round" })).toBeTruthy();
  });

  it("shows the accused no buttons, and the vote dialog cannot be dismissed", async () => {
    const { s, spy, civilians } = await started();
    s.renderAs(spy);
    await s.act2(() =>
      (civilians[0] === HOST
        ? s.host
        : (s.guests.get(civilians[0] as string) as GuestSession)
      ).send({ type: "accuse", accusedId: spy })
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/everyone is voting on you/i)).toBeTruthy();
    expect(within(dialog).queryByRole("button")).toBeNull();

    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("explains a failed vote with a toast", async () => {
    const { s, civilians } = await started();
    const [a, b, c, d] = [HOST, ...civilians.filter((id) => id !== HOST)].slice(
      0,
      4
    ) as string[];
    void d;
    s.renderAs(a as string);
    const send = (id: string, intent: Parameters<GuestSession["send"]>[0]) =>
      (id === HOST ? s.host : (s.guests.get(id) as GuestSession)).send(intent);
    await s.act2(() =>
      send(b as string, { type: "accuse", accusedId: c as string })
    );
    for (const id of s.round().participants.filter((p) => p !== c)) {
      await s.act2(() =>
        send(id, { type: "castVote", ballot: id === a ? "not_spy" : "spy" })
      );
    }
    expect(s.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("vote failed"),
      })
    );
  });

  it("host can end the round after confirming", async () => {
    const { s } = await started();
    s.renderAs(HOST);
    const u = user();
    await u.click(screen.getByRole("button", { name: /end round/i }));
    await u.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "End round",
      })
    );
    await s.settle();
    expect(s.state().lastRound?.end).toEqual({
      kind: "cancelled",
      reason: "hostAborted",
    });
  });

  it("tells late joiners to wait and gives them no secrets", async () => {
    const { s } = await started();
    await act(async () => void (await s.addGuest(9, "Latecomer")));
    await s.settle();
    s.renderAs(pid(9));
    expect(screen.getByText(/you will play in the next one/i)).toBeTruthy();
    expect(screen.queryByRole("timer")).toBeNull();
    expect(
      screen.queryByRole("list", { name: "Possible locations" })
    ).toBeNull();
  });
});

describe("connection states", () => {
  it("shows a banner but keeps the last view when the host drops", async () => {
    const s = await setup(2);
    s.renderAs(pid(1));
    await s.act2(() => s.net.disconnect(HOST));
    expect(screen.getByRole("alert").textContent).toMatch(
      /lost connection to the host/i
    );
    expect(screen.getByRole("region", { name: "Players" })).toBeTruthy();

    await s.act2(() => s.net.reconnect(HOST));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a final screen when kicked and leaves via the button", async () => {
    const s = await setup(2);
    const onLeave = s.renderAs(pid(2));
    await s.act2(() => s.host.send({ type: "kick", target: pid(2) }));
    expect(screen.getByText(/removed you from this room/i)).toBeTruthy();
    await user().click(screen.getByRole("button", { name: /back to start/i }));
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it("tells guests the room closed when the host leaves", async () => {
    const s = await setup(1);
    s.renderAs(pid(1));
    await s.act2(() => s.host.send({ type: "leave" }));
    expect(screen.getByText(/host closed the room/i)).toBeTruthy();
  });

  it("lets a guest retry with another name after nameTaken", async () => {
    const s = await setup(0);
    await act(async () => void (await s.addGuest(1, "HOST")));
    await s.settle();
    s.renderAs(pid(1));
    expect(screen.getByText(/name is already taken/i)).toBeTruthy();

    const u = user();
    const input = screen.getByLabelText("another name");
    await u.clear(input);
    await u.type(input, "Newcomer");
    await u.click(screen.getByRole("button", { name: /try again/i }));
    await s.settle();
    expect(screen.getByRole("region", { name: "Players" })).toBeTruthy();
    expect(s.state().players.map((p) => p.name)).toContain("Newcomer");
  });

  it("leaving needs a confirmation", async () => {
    const s = await setup(1);
    const onLeave = s.renderAs(pid(1));
    const u = user();
    await u.click(screen.getByRole("button", { name: /leave/i }));
    expect(onLeave).not.toHaveBeenCalled();
    await u.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Leave" })
    );
    expect(onLeave).toHaveBeenCalledOnce();
  });
});

describe("in Ukrainian", () => {
  it("speaks Ukrainian in the lobby, with correct plural forms", async () => {
    const s = await setup(1);
    s.renderAs(HOST, vi.fn(), "uk");
    expect(screen.getByRole("button", { name: /почати гру/i })).toBeTruthy();
    expect(screen.getByText("потрібен ще 1 гравець, щоб почати")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Гравці" })).toBeTruthy();
    expect(screen.getByText("(ви)")).toBeTruthy();
    expect(document.documentElement.lang).toBe("uk");
  });

  it("tells a guest the round settings with Ukrainian plurals", async () => {
    const s = await setup(2);
    s.renderAs(pid(1), vi.fn(), "uk");
    expect(screen.getByText("1 шпигун, 10 хвилин на раунд")).toBeTruthy();
  });

  it("explains a refusal in Ukrainian", async () => {
    const s = await setup(2);
    s.renderAs(pid(1), vi.fn(), "uk");
    await s.act2(() => s.guests.get(pid(1))?.send({ type: "startRound" }));
    expect(s.toast).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Це може зробити лише хост." })
    );
  });
});
