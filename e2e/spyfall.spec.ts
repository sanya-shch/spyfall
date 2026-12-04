import { type Page, expect, test } from "@playwright/test";

import {
  type Player,
  expectLobby,
  hostRoom,
  joinRoom,
  locationOnCard,
  newPlayer,
  playerRow,
  playersPanel,
  seats,
} from "./helpers";

/** Host plus `guests`, all seated in one lobby. */
async function lobby(
  browser: Parameters<typeof newPlayer>[0],
  guests: string[]
) {
  const host = await newPlayer(browser, "Hosty");
  const invite = await hostRoom(host);
  const joined: Player[] = [];
  for (const name of guests) {
    const guest = await newPlayer(browser, name);
    await joinRoom(guest, invite);
    joined.push(guest);
  }
  const everyone = [host, ...joined];
  await expectLobby(everyone);
  return { host, guests: joined, everyone, invite };
}

async function startRound(host: Player) {
  const start = host.page.getByRole("button", { name: /start game/i });
  await expect(start).toBeEnabled();
  await start.click();
}

const confirm = (page: Page, name: string) =>
  page.getByRole("dialog").getByRole("button", { name, exact: true }).click();

test("friends find each other through an invite link", async ({ browser }) => {
  const host = await newPlayer(browser, "Hosty");
  const guest = await newPlayer(browser, "Guesty");

  const invite = await hostRoom(host);
  expect(invite).toMatch(/#\/join\/[A-Z2-9]{6}~/);
  await joinRoom(guest, invite);

  await expectLobby([host, guest]);
  await expect(
    guest.page.getByText(/waiting for the host to start/i)
  ).toBeVisible();
  await expect(
    host.page.getByText(/need 1 more player to begin/i)
  ).toBeVisible();
  await expect(
    host.page.getByRole("button", { name: /start game/i })
  ).toBeDisabled();
  await expect(
    playersPanel(host.page).getByText("host", { exact: true })
  ).toBeVisible();
});

test("a bad invite link explains itself instead of hanging", async ({
  page,
}) => {
  await page.goto("#/join/definitely-not-valid");
  await expect(page.getByRole("alert")).toContainText(/not valid/i);
});

test("a full round: secret roles, a vote that catches the spy, points", async ({
  browser,
}) => {
  const { host, everyone } = await lobby(browser, ["Ann", "Bob"]);
  await startRound(host);
  const { spy, civilians } = await seats(everyone);

  // Civilians all see the same location; the spy does not see one on their card.
  const places = await Promise.all(
    civilians.map((c) => locationOnCard(c.page))
  );
  expect(new Set(places).size).toBe(1);
  expect(places[0]).not.toBe("");
  await expect(spy.page.locator(".game-card")).not.toContainText(
    places[0] as string
  );

  // A civilian puts the spy to the vote; everyone else votes "spy".
  const [accuser, other] = civilians as [Player, Player];
  await playerRow(accuser.page, spy.name)
    .getByRole("button", { name: "Put to vote" })
    .click();
  await confirm(accuser.page, "Put to vote");

  await expect(spy.page.getByRole("dialog")).toContainText(
    /everyone is voting on you/i
  );
  for (const voter of [accuser, other]) {
    const dialog = voter.page.getByRole("dialog", {
      name: `Is ${spy.name} the spy?`,
    });
    await dialog.getByRole("button", { name: "Spy", exact: true }).click();
  }

  for (const { page } of everyone) {
    const result = page.getByRole("region", { name: "Last round" });
    await expect(result).toContainText(`${spy.name} was the spy`);
    await expect(result).toContainText(places[0] as string);
  }
  // Accuser +2, the other civilian +1, the spy nothing.
  await expect(
    playerRow(host.page, accuser.name).locator(".points")
  ).toHaveText("2");
  await expect(playerRow(host.page, other.name).locator(".points")).toHaveText(
    "1"
  );
  await expect(playerRow(host.page, spy.name).locator(".points")).toHaveText(
    "0"
  );
});

test("the spy can win the round by naming the location", async ({
  browser,
}) => {
  const { host, everyone } = await lobby(browser, ["Ann", "Bob"]);
  await startRound(host);
  const { spy, civilians } = await seats(everyone);
  const place = await locationOnCard((civilians[0] as Player).page);

  await spy.page.getByRole("button", { name: "Guess the location" }).click();
  const dialog = spy.page.getByRole("dialog", { name: "Where are we?" });
  await dialog.getByRole("button", { name: place, exact: true }).click();
  await dialog.getByRole("button", { name: "Yes, guess" }).click();

  for (const { page } of everyone) {
    await expect(
      page.getByRole("region", { name: "Last round" })
    ).toContainText("guessed the location");
  }
  await expect(playerRow(host.page, spy.name).locator(".points")).toHaveText(
    "4"
  );
});

test("reloading the host's page keeps the room, the roles and the game going", async ({
  browser,
}) => {
  const { host, everyone, invite } = await lobby(browser, ["Ann", "Bob"]);
  await startRound(host);
  const before = await seats(everyone);
  const code = /#\/join\/([A-Z2-9]{6})~/.exec(invite)?.[1] as string;
  const place = await locationOnCard((before.civilians[0] as Player).page);

  await host.page.reload();

  // The host is back in the very same room...
  await expect(
    host.page.getByText(`Room ${code}`, { exact: true })
  ).toBeVisible();
  // ...guests were told about the outage and recovered on their own...
  for (const guest of everyone.filter((p) => p !== host)) {
    await expect(guest.page.getByRole("alert")).toHaveCount(0);
    await expect(guest.page.getByRole("timer")).toBeVisible();
  }
  // ...and nobody's secret changed.
  const after = await seats(everyone);
  expect(after.spy.name).toBe(before.spy.name);
  for (const civilian of after.civilians) {
    expect(await locationOnCard(civilian.page)).toBe(place);
  }

  // The game is still playable: the spy names the location.
  await after.spy.page
    .getByRole("button", { name: "Guess the location" })
    .click();
  const dialog = after.spy.page.getByRole("dialog", { name: "Where are we?" });
  await dialog.getByRole("button", { name: place, exact: true }).click();
  await dialog.getByRole("button", { name: "Yes, guess" }).click();
  await expect(
    host.page.getByRole("region", { name: "Last round" })
  ).toBeVisible();
});

test("reloading a guest's page returns them to their seat", async ({
  browser,
}) => {
  const { host, guests, everyone } = await lobby(browser, ["Ann", "Bob"]);
  await startRound(host);
  const { spy } = await seats(everyone);
  const ann = guests[0] as Player;
  const wasSpy = ann === spy;

  await ann.page.reload();

  await expect(ann.page.getByRole("timer")).toBeVisible();
  await expect(ann.page.getByText("YOU ARE THE SPY!")).toBeVisible({
    visible: wasSpy,
  });
  await expect(playersPanel(host.page).getByRole("listitem")).toHaveCount(3);
  await expect(
    playerRow(host.page, "Ann").getByRole("img", { name: "online" })
  ).toBeVisible();
});

test("the host removes a player, who is told and cannot slip back in", async ({
  browser,
}) => {
  const { host, guests, invite } = await lobby(browser, ["Ann", "Bob"]);
  const ann = guests[0] as Player;

  await playerRow(host.page, "Ann")
    .getByRole("button", { name: "Kick" })
    .click();
  await confirm(host.page, "Kick player");

  await expect(ann.page.getByText(/removed you from this room/i)).toBeVisible();
  await expect(playersPanel(host.page).getByRole("listitem")).toHaveCount(2);

  // Trying the same link again does not get them back in.
  await ann.page.goto("about:blank");
  await joinAgain(ann, invite);
  await expect(playersPanel(host.page).getByText("Ann")).toHaveCount(0);
});

async function joinAgain(player: Player, invite: string) {
  await player.page.goto(invite);
  await player.page.getByLabel("username").fill(player.name);
  await player.page.getByRole("button", { name: "Join Game" }).click();
  await player.page.waitForTimeout(3000);
}

test("closing the room tells everyone", async ({ browser }) => {
  const { host, guests } = await lobby(browser, ["Ann", "Bob"]);

  await host.page.getByRole("button", { name: /close room/i }).click();
  await confirm(host.page, "Close room");

  for (const guest of guests) {
    await expect(guest.page.getByText(/host closed the room/i)).toBeVisible();
  }
});

test("a guest who leaves is removed for everyone", async ({ browser }) => {
  const { host, guests } = await lobby(browser, ["Ann", "Bob"]);
  const bob = guests[1] as Player;

  await bob.page.getByRole("button", { name: /^leave/i }).click();
  await confirm(bob.page, "Leave");

  await expect(playersPanel(host.page).getByRole("listitem")).toHaveCount(2);
  await expect(playersPanel(host.page).getByText("Bob")).toHaveCount(0);
});
