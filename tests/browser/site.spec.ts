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
    await expect(page.locator(".gallery [aria-haspopup=dialog]")).toHaveCount(2);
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

test("the first screen loads only the two hero previews and defers other requests", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".gallery [aria-haspopup=dialog]")).toHaveCount(2);
  await page.locator(".gallery img").evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
  expect(requests.filter(url => url.endsWith(".webp"))).toHaveLength(2);
  expect(requests).not.toContain(latestUrl);
  await page.locator(".intro .gold").click();
  await expect(page.locator("[data-status]")).toContainText("first release");
  await page.locator("#community").scrollIntoViewIfNeeded();
  await expect.poll(() => requests.some(url => url.endsWith("/valley-night.webp"))).toBe(true);
  await page.locator("#download").scrollIntoViewIfNeeded();
  expect(requests.filter(url => url === latestUrl)).toHaveLength(1);
});

test("the two hero windows overlap below the instance cards without covering the controls", async ({ page }) => {
  await page.goto("/ru/");
  for (const width of [1440, 1024, 861, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const main = (await page.locator("[data-screen=library]").boundingBox())!;
    const settings = (await page.locator("[data-screen=themes]").boundingBox())!;
    const overlap = (main.y + main.height - settings.y) / main.height;
    expect(overlap).toBeGreaterThan(.1);
    expect(overlap).toBeLessThan(.3);
    expect(settings.x).toBeGreaterThan(main.x);
    expect(settings.x).toBeLessThan(main.x + main.width);
    expect(settings.x + settings.width).toBeGreaterThan(main.x + main.width);
  }
  await expect(page.locator("[data-shift], [data-slide]")).toHaveCount(0);
});

test("each screenshot opens directly, shows the right original and restores focus", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ru/");
  const dialog = page.getByRole("dialog");
  for (const link of await page.locator("[data-screen]").all()) {
    await link.scrollIntoViewIfNeeded();
    await expect(link.locator("img")).toBeVisible();
    const before = await page.evaluate(() => window.scrollY);
    const original = (await link.getAttribute("href"))!;
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName((await link.getAttribute("data-title"))!);
    await expect(dialog.locator("[data-close]")).toBeFocused();
    await expect(dialog.locator(".full")).toHaveAttribute("href", new URL(original, page.url()).href);
    await expect(dialog.locator("img")).toHaveAttribute("src", new URL(original, page.url()).href);
    expect(await dialog.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(link).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  }
});

test("a drag that starts before the zoomed image reaches the pointer keeps the viewer open", async ({ page }) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog");
  // Hold the opening and zoom at their first frame, then let the image
  // move under the pressed pointer. This must pan, not dismiss the viewer.
  await page.evaluate(() => {
    const picture = document.querySelector(".picture")!;
    for (const selector of ["[data-screen=themes]", "[data-zoom]"]) {
      document.querySelector<HTMLElement>(selector)!.click();
      for (const animation of picture.getAnimations()) {
        animation.pause();
        animation.currentTime = 0;
      }
    }
  });
  const zoom = dialog.locator(".zoom");
  const area = (await zoom.boundingBox())!;
  const x = area.x + area.width / 2;
  const y = area.y + area.height / 2;
  const left = await zoom.evaluate(e => e.scrollLeft);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await dialog.locator(".picture").evaluate(e => e.getAnimations().forEach(a => a.finish()));
  await page.mouse.move(x - 100, y, { steps: 4 });
  await page.mouse.up();
  await expect(dialog).toHaveClass(/magnified/);
  expect(await zoom.evaluate(e => e.scrollLeft)).toBeGreaterThan(left + 90);
  await page.mouse.click(x, y);
  await expect(dialog).not.toHaveClass(/magnified/);
  await expect(dialog).toBeVisible();
  await page.mouse.click(10, y);
  await expect(dialog).toBeHidden();
});

test("zoom, drag and close work in place, including during opening", async ({ page }) => {
  await page.goto("/");
  const link = page.locator("[data-screen=themes]");
  const dialog = page.getByRole("dialog");
  await link.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await link.click();
  await dialog.locator("[data-zoom]").click();
  const zoom = dialog.locator(".zoom");
  const area = (await zoom.boundingBox())!;
  const x = area.x + area.width / 2;
  const y = area.y + area.height / 2;
  await expect(dialog.locator("img")).toHaveCSS("width", "2320px");
  const left = await zoom.evaluate(e => e.scrollLeft);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100, y + 5, { steps: 6 });
  await page.mouse.up();
  expect(await zoom.evaluate(e => e.scrollLeft)).toBeGreaterThan(left + 90);
  await expect(dialog).toHaveClass(/magnified/);
  await dialog.locator("[data-zoom]").click();
  await expect(dialog).not.toHaveClass(/magnified/);
  for (const [width, height] of [[320, 640], [390, 844], [700, 320]] as const) {
    await page.setViewportSize({ width, height });
    await checkLayout(page);
    await expect(dialog.locator("[data-close]")).toBeInViewport({ ratio: 1 });
    await expect(dialog.locator(".picture")).toBeInViewport({ ratio: 1 });
  }
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
  await dialog.locator("[data-close]").click();
  await expect(link).toBeFocused();
  await expect(page.locator("dialog img")).toHaveCount(0);
});

test("slow originals never leave a blank frame or replace a later selection", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", r => {
    if (r.url().endsWith(".webp")) requests.push(r.url());
  });
  await page.goto("/");
  const library = page.locator("[data-screen=library]");
  const themes = page.locator("[data-screen=themes]");
  const original = new URL((await library.getAttribute("href"))!, page.url()).href;
  const next = new URL((await themes.getAttribute("href"))!, page.url()).href;
  const pending = Promise.withResolvers<void>();
  await page.route(original, async route => {
    await pending.promise;
    await route.continue();
  });
  const dialog = page.getByRole("dialog");
  await library.click();
  await expect.poll(() => requests.includes(original)).toBe(true);
  expect(await dialog.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await themes.click();
  await expect(dialog.locator("img")).toHaveAttribute("src", next);
  const finished = page.waitForResponse(original);
  pending.resolve();
  await finished;
  await dialog.locator("img").evaluate((img: HTMLImageElement) => img.decode());
  await expect(dialog.locator("img")).toHaveAttribute("src", next);
  expect(requests).toHaveLength(4);
});

test("a failed original retains the preview and can be retried", async ({ page }) => {
  await page.goto("/");
  const link = page.locator("[data-screen=library]");
  const original = new URL((await link.getAttribute("href"))!, page.url()).href;
  await page.route(original, route => route.abort(), { times: 1 });
  await link.click();
  const dialog = page.getByRole("dialog");
  const image = dialog.locator("img");
  await expect(dialog.locator(".image-error")).toBeVisible();
  expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await dialog.locator("[data-reload]").click();
  await expect(image).toHaveAttribute("src", original);
  await expect(dialog.locator(".image-error")).toBeHidden();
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
    await expect(page.locator("[data-screen] img:visible")).toHaveCount(5);
    await expect(page.locator("[data-builds]")).toBeVisible();
    await page.locator("summary").first().click();
    await expect(page.locator("details p").first()).toBeVisible();
    await checkLayout(page);
  });
});
