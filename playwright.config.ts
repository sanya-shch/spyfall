import { defineConfig } from "@playwright/test";

import { launchOptions } from "./e2e/launch";

const RELAY_PORT = 7777;
const APP_PORT = 5174;

/**
 * End-to-end tests run the real app in real browsers and connect them with the
 * real Trystero/WebRTC stack. Only the Nostr relay is local (e2e/relay.mjs), so
 * they need no internet. `CHROMIUM_PATH` points at a custom Chromium when the
 * bundled one is not installed (`npx playwright install chromium`).
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  globalSetup: "./e2e/global-setup.ts",
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${APP_PORT}/spyfall/`,
    locale: "en-US",
    trace: "retain-on-failure",
    launchOptions,
  },
  webServer: [
    {
      command: `node e2e/relay.mjs ${RELAY_PORT}`,
      port: RELAY_PORT,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npx vite --port ${APP_PORT} --strictPort`,
      url: `http://localhost:${APP_PORT}/spyfall/`,
      env: {
        VITE_RELAY_URLS: JSON.stringify([`ws://localhost:${RELAY_PORT}`]),
      },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
