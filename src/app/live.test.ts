// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSeededRng } from "../core";
import { LOCS, pid } from "../core/testing";
import {
  createHostSession,
  createManualClock,
  createMemoryNetwork,
} from "../net";
import { StartError, joinRoom } from "./live";
import { loadSaved } from "./saved-session";

// Use the in-memory network instead of the real WebRTC transport.
const hold: { net?: ReturnType<typeof createMemoryNetwork> } = {};
vi.mock("../net", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../net")>()),
  createTrysteroGuestTransport: vi.fn(async (roomId: string) =>
    (hold.net as ReturnType<typeof createMemoryNetwork>).createGuest(
      pid(1),
      roomId
    )
  ),
}));

beforeEach(() => {
  localStorage.clear();
  hold.net = createMemoryNetwork();
});
afterEach(() => vi.clearAllMocks());

async function roomId() {
  const host = await createHostSession({
    transport: (hold.net as ReturnType<typeof createMemoryNetwork>).createHost(
      pid(0),
      "ABCDEF"
    ),
    clock: createManualClock(),
    rng: createSeededRng(1),
    pool: LOCS,
    code: "ABCDEF",
    hostName: "Host",
  });
  return host.roomId;
}

describe("joinRoom", () => {
  it("remembers the seat as soon as the join starts, not only once the host answers", async () => {
    const id = await roomId();
    const active = await joinRoom(id, "  Gus ");
    expect(active.kind).toBe("guest");
    // Saved before any state arrives, with the name cleaned up.
    expect(loadSaved()).toMatchObject({
      kind: "guest",
      roomId: id,
      name: "Gus",
    });
  });

  it("saves nothing when the join is refused up front", async () => {
    const id = await roomId();
    await expect(joinRoom(id, "   ")).rejects.toMatchObject({
      reason: "invalidName",
    });
    await expect(joinRoom("not-an-invite", "Gus")).rejects.toBeInstanceOf(
      StartError
    );
    expect(loadSaved()).toBeNull();
  });
});
