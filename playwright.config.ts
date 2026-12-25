import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4361";
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  forbidOnly: true,
  use: {
    baseURL,
    browserName: "chromium",
    headless: true,
    serviceWorkers: "block",
  },
  webServer: {
    command: "pnpm preview --port 4361",
    url: baseURL,
    reuseExistingServer: false,
  },
});
