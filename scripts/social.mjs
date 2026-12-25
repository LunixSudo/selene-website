// Render the share cards offline, using the same assets as the website.
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

function data(file, type) {
  return `data:${type};base64,${readFileSync(file).toString("base64")}`;
}

const assets = "public/assets";
const fonts = readFileSync("src/styles/fonts.css", "utf8").replace(
  /url\("(\/assets\/fonts\/[^"]+)"\)/g,
  (_, path) => `url("${data("public" + path, "font/woff2")}")`,
);
const stars = data(`${assets}/stars.svg`, "image/svg+xml");
const moon = data(`${assets}/moon.svg`, "image/svg+xml");
const logo = data(`${assets}/logo.svg`, "image/svg+xml");
const lake = data(`${assets}/valley-night.webp`, "image/webp");
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
  for (const locale of ["en", "ru"]) {
    const screen = data(`src/assets/screens/library-${locale}.webp`, "image/webp");
    const platforms = locale === "ru" ? "для Windows и Linux" : "for Windows and Linux";
    await page.setContent(`<!doctype html>
      <html lang="${locale}"><meta charset="utf-8">
      <style>
        ${fonts}
        body { margin: 0; height: 630px; color: #f3efff; background: url(${stars}), linear-gradient(#130f33, #201646 58%, #261951); }
        main { position: absolute; top: 62px; left: 66px; }
        .brand { display: flex; align-items: center; gap: 12px; font: 520 26px Onest; }
        .brand img { width: 52px; margin-left: -5px; }
        h1 { font: 700 108px/.92 "Pixelify Sans"; margin: 30px 0 20px; text-shadow: 0 5px #55458d; }
        h1 span { display: block; font-size: 58px; margin-top: 12px; color: #c9bdf1; font-weight: 500; text-shadow: none; }
        p { margin: 0; font: 520 30px/1.36 Onest; }
        p span { color: #ffe591; }
        .moon { position: absolute; top: 102px; left: 433px; width: 74px; filter: drop-shadow(0 0 22px #ffd26f75); }
        .lake { position: absolute; bottom: 0; width: 100%; image-rendering: pixelated; mask: linear-gradient(transparent 29%, #0004 42%, black 65%); }
        .screen { position: absolute; right: 56px; top: 94px; width: 600px; border-radius: 14px; outline: 1px solid #d5c9ff4f; box-shadow: 0 30px 60px -15px #090521a6; }
      </style>
      <img class="lake" src="${lake}">
      <main>
        <div class="brand"><img src="${logo}">selene.games</div>
        <h1>Selene <span>Launcher</span></h1>
        <p>Minecraft: Java Edition<br><span>${platforms}</span></p>
      </main>
      <img class="moon" src="${moon}">
      <img class="screen" src="${screen}">
    </html>`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(image => image.decode()));
    });
    await page.screenshot({ path: `${assets}/selene-${locale}.png` });
  }
  await page.context().close();
} finally {
  await browser.close();
}
