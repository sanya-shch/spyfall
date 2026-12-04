import type { LaunchOptions } from "@playwright/test";

/** Shared by the Playwright config and the preflight check. */
export const launchOptions: LaunchOptions = {
  ...(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {}),
  args: [
    // Loopback candidates must be usable between browsers on one machine.
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    ...(process.env.PW_NO_SANDBOX || process.env.CI ? ["--no-sandbox"] : []),
  ],
};
