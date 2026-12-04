import { type Page, expect, test } from "@playwright/test";

import { hostRoom, joinRoom, newPlayer, playerRow, seats } from "./helpers";

/**
 * Regenerates the README screenshots by playing a real round:
 *   SCREENSHOTS=1 npm run e2e -- screenshots
 * Skipped in normal runs.
 */
test.skip(
  !process.env.SCREENSHOTS,
  "set SCREENSHOTS=1 to regenerate docs/screenshots"
);

const OUT = "docs/screenshots";
/** Toasts are transient noise in a screenshot: close them first. */
async function shot(page: Page, name: string) {
  // Toasts come and go by themselves, so always click whichever one is first.
  while ((await page.locator(".toast-close").count()) > 0) {
    await page
      .locator(".toast-close")
      .first()
      .click({ timeout: 2000 })
      .catch(() => undefined);
  }
  await expect(page.locator(".toast")).toHaveCount(0);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

test("capture the README screenshots", async ({ browser }) => {
  test.setTimeout(180_000);

  // Home: a quiet desktop viewport, pointer parked away from the wallpaper.
  const visitor = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  });
  const home = await visitor.newPage();
  await home.goto("./");
  await expect(home.getByRole("button", { name: "HOST GAME" })).toBeVisible();
  await home.mouse.move(1270, 710);
  await home.waitForTimeout(600);
  await shot(home, "home");

  // A table of four.
  const names = ["Alex", "Bo", "Cy", "Dana"];
  const players = await Promise.all(names.map((n) => newPlayer(browser, n)));
  const [host, ...guests] = players as [
    (typeof players)[number],
    ...typeof players,
  ];
  for (const p of players)
    await p.page.setViewportSize({ width: 1100, height: 1000 });
  const invite = await hostRoom(host);
  for (const g of guests) await joinRoom(g, invite);
  for (const p of players) await p.page.mouse.move(5, 995);

  await host.page.getByText("Dana").first().waitFor();
  await shot(host.page, "lobby");

  await host.page.getByRole("button", { name: /start game/i }).click();
  const { spy, civilians } = await seats(players);
  const civilian =
    civilians.find((c) => c !== host) ?? (civilians[0] as typeof host);
  await expect(civilian.page.locator(".game-card img")).toBeVisible();
  await civilian.page.waitForTimeout(500);
  await shot(civilian.page, "round-civilian");
  await shot(spy.page, "round-spy");

  // A vote against the spy, seen by a voter.
  const accuser = civilians[0] as typeof host;
  await playerRow(accuser.page, spy.name)
    .getByRole("button", { name: "Put to vote" })
    .click();
  await accuser.page
    .getByRole("dialog")
    .getByRole("button", { name: "Put to vote", exact: true })
    .click();
  const voter = civilians[1] as typeof host;
  await expect(voter.page.getByRole("dialog")).toContainText(spy.name);
  await voter.page.waitForTimeout(400);
  await shot(voter.page, "vote");

  for (const v of civilians) {
    await v.page
      .getByRole("dialog")
      .getByRole("button", { name: "Spy", exact: true })
      .click();
  }
  await expect(
    host.page.getByRole("region", { name: "Last round" })
  ).toBeVisible();
  await host.page.waitForTimeout(400);
  await shot(host.page, "result");

  // The same lobby on a phone, in Ukrainian.
  const phone = await browser.newContext({
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await phone.addInitScript(() => localStorage.setItem("spyfall:lang", "uk"));
  const mobile = await phone.newPage();
  await mobile.goto(invite);
  await mobile.getByLabel("ім'я").fill("Оксана");
  await mobile.getByRole("button", { name: "Приєднатися" }).click();
  await expect(mobile.getByRole("region", { name: "Гравці" })).toBeVisible();
  await mobile.waitForTimeout(500);
  await shot(mobile, "mobile-uk");
});
