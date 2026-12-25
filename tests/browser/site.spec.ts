import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { latestUrl } from "../../src/lib/releases";

const headers = { "Access-Control-Allow-Origin": "*" };

test.beforeEach(async ({ page }) => {
  await page.route(latestUrl, route => route.fulfill({ status: 404, headers, json: {} }));
});

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

async function checkLayout(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const path of ["/", "/ru/"]) {
  test(`${path} has responsive content and accessible navigation`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator(".gallery")).toHaveClass(/ready/);
    await page.locator("#download").scrollIntoViewIfNeeded();
    await expect(page.locator("[data-status]")).toContainText(path === "/" ? "first release" : "Первый релиз");
    await expect(page.locator("[data-file]:visible")).toHaveCount(0);
    for (const width of [1440, 1024, 861, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await checkLayout(page);
    }
    await page.getByRole("button", { name: /Menu|Меню/ }).click();
    await expect(page.locator("#sections")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#sections")).toBeHidden();
    await expect(page.locator(".key")).toBeFocused();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
  });
}

test("the first screen loads one screenshot and defers the API and landscape", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".gallery")).toHaveClass(/ready/);
  await page.locator(".screen img").evaluate((image: HTMLImageElement) => image.decode());
  expect(requests.filter(url => url.endsWith(".webp"))).toHaveLength(1);
  expect(requests).not.toContain(latestUrl);
  await page.locator(".intro .gold").click();
  await expect(page.locator("[data-status]")).toContainText("first release");
  await page.locator("#community").scrollIntoViewIfNeeded();
  await expect.poll(() => requests.some(url => url.endsWith("/valley-night.webp"))).toBe(true);
  await page.locator("#download").scrollIntoViewIfNeeded();
  expect(requests.filter(url => url === latestUrl)).toHaveLength(1);
});

test("the viewer keeps up with rapid changes, scales down, and restores focus", async ({ page }) => {
  await page.goto("/ru/");
  await page.locator(".screen").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft", "Home", "End"]) {
    await page.keyboard.press(key);
  }
  await expect(dialog.locator("#slide-title")).toHaveText("Оформление");
  // The new image crossfades over the old one before the old node is removed.
  await expect(dialog.locator("img").last()).toHaveAttribute("src", /themes-ru/);
  await expect(dialog.locator("img")).toHaveCount(1);
  for (const [width, height] of [[320, 640], [390, 844], [700, 320]] as const) {
    await page.setViewportSize({ width, height });
    await checkLayout(page);
    await expect(dialog.locator("[data-close]")).toBeInViewport({ ratio: 1 });
    await expect(dialog.locator(".zoom")).toBeInViewport({ ratio: 1 });
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator(".screen")).toBeFocused();
  await expect(page.locator(".screen img").last()).toHaveAttribute("src", /themes-ru/);
  await expect(page.locator(".screen img")).toHaveCount(1);
});

test("a failed image stays on the page and can be retried", async ({ page }) => {
  await page.route("**/_astro/worlds-*.webp", route => route.abort());
  await page.goto("/");
  await page.locator("[data-slide=worlds]").click();
  await expect(page.locator(".screen .image-error")).toBeVisible();
  await expect(page).toHaveURL("/");
  await page.unroute("**/_astro/worlds-*.webp");
  await page.locator("[data-slide=worlds]").click();
  await expect(page.locator(".screen .image-error")).toBeHidden();
  await expect(page.locator(".screen img")).toHaveCount(1);
  await expect(page.locator(".screen img")).toHaveAttribute("src", /worlds-en/);
});

test("API retry exposes only the published platform and retains GitHub fallback links", async ({ page }) => {
  const name = "SeleneLauncher-Windows-Setup-2.0.1.exe";
  const url = "https://github.com/LunixSudo/selene-launcher/releases/download/v2.0.1/" + name;
  await page.route(latestUrl, route => route.fulfill({ headers, json: {
    tag_name: "v2.0.1", prerelease: false, draft: false,
    assets: [{ name, state: "uploaded", size: 12, browser_download_url: url }],
  } }));
  await page.route(latestUrl, route => route.fulfill({ status: 429, headers }), { times: 1 });
  await page.goto("/#download");
  await expect(page.locator("[data-builds]")).toBeVisible();
  await page.locator("[data-retry]").click();
  await expect(page.locator("[data-file]:visible")).toHaveCount(1);
  await expect(page.locator("[data-file=setup]")).toHaveAttribute("href", url);
  await expect(page.locator("[data-os]:visible")).toHaveCount(1);
  await expect(page.locator("[data-action]")).toHaveText("Download");
  await expect(page.locator("[data-builds]")).toBeVisible();
});

test.describe("language selection", () => {
  test.use({ locale: "ru-RU", reducedMotion: "reduce" });
  test("keeps the anchor and remembers a manual choice", async ({ page }) => {
    await page.goto("/?from=link#faq");
    await expect(page).toHaveURL("/ru/?from=link#faq");
    await page.locator("[data-language]").click();
    await expect(page).toHaveURL("/#faq");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("supports a manual switch when storage is disabled", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("disabled"); } });
    });
    await page.goto("/ru/");
    await page.locator("[data-language]").click();
    await expect(page).toHaveURL("/?lang=en");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

test.describe("static fallback", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 360, height: 720 } });
  test("navigation, screenshots, FAQ and download links are usable without JS", async ({ page }) => {
    await page.goto("/ru/");
    await expect(page.locator("#sections")).toBeVisible();
    await expect(page.locator("[data-slide]:visible")).toHaveCount(5);
    await expect(page.locator("[data-builds]")).toBeVisible();
    await page.locator("summary").first().click();
    await expect(page.locator("details p").first()).toBeVisible();
    await checkLayout(page);
  });
});
