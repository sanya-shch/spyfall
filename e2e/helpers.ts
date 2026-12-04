import { type Browser, type Page, expect } from "@playwright/test";

export interface Player {
  readonly name: string;
  readonly page: Page;
}

/** Every player gets their own browser context: separate storage, separate identity. */
export async function newPlayer(
  browser: Browser,
  name: string
): Promise<Player> {
  const context = await browser.newContext({
    viewport: { width: 1100, height: 900 },
  });
  return { name, page: await context.newPage() };
}

export async function hostRoom({ page, name }: Player): Promise<string> {
  await page.goto("./");
  await page.getByRole("button", { name: "HOST GAME" }).click();
  await page.getByLabel("username").fill(name);
  await page.getByRole("button", { name: "Create Game" }).click();
  await expect(page.getByText(/^Room [A-Z2-9]{6}$/)).toBeVisible();
  return page.getByRole("textbox", { name: "Invite link" }).inputValue();
}

export async function joinRoom(
  { page, name }: Player,
  invite: string
): Promise<void> {
  await page.goto(invite);
  await page.getByLabel("username").fill(name);
  await page.getByRole("button", { name: "Join Game" }).click();
  await expect(playersPanel(page).getByText(name)).toBeVisible();
}

export const playersPanel = (page: Page) =>
  page.getByRole("region", { name: "Players" });

export const playerRow = (page: Page, name: string) =>
  playersPanel(page).getByRole("listitem").filter({ hasText: name });

/** Waits until everyone sees every name in the lobby. */
export async function expectLobby(players: Player[]): Promise<void> {
  for (const { page } of players) {
    for (const { name } of players) {
      await expect(playersPanel(page).getByText(name)).toBeVisible();
    }
  }
}

export interface Seats {
  spy: Player;
  civilians: Player[];
}

/** After a round starts: who is the spy, as shown on their own screen. */
export async function seats(players: Player[]): Promise<Seats> {
  for (const { page } of players)
    await expect(page.getByRole("timer")).toBeVisible();
  const flags = await Promise.all(
    players.map(({ page }) => page.getByText("YOU ARE THE SPY!").isVisible())
  );
  const spies = players.filter((_, i) => flags[i]);
  expect(spies).toHaveLength(1);
  return {
    spy: spies[0] as Player,
    civilians: players.filter((p) => !spies.includes(p)),
  };
}

export const locationOnCard = (page: Page) =>
  page.locator(".game-card .text").innerText();
