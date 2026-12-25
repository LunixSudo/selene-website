import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { channels } from "../src/lib/links.ts";
import { latestUrl } from "../src/lib/releases.ts";

const domain = "https://selene.games";
const read = file => readFileSync(`dist/${file}`, "utf8");
const routes = { en: "/", ru: "/ru/" };

test("Pages gets both landing pages, the domain, 404 and the existing short links", () => {
  assert.equal(read("CNAME").trim(), "selene.games");
  assert.ok(read("robots.txt").includes(`${domain}/sitemap.xml`));
  assert.match(read("404.html"), /name="robots" content="noindex"/);
  for (const [channel, { url }] of Object.entries(channels)) {
    const html = read(`${channel}/index.html`);
    assert.ok(html.includes(`content="0; url=${url}"`));
    assert.ok(html.includes(`href="${url}"`));
    assert.equal(new URL(url).protocol, "https:");
  }
  assert.equal(readdirSync("dist", { recursive: true }).filter(f => f.endsWith(".html")).length, 6);
});

for (const [lang, path] of Object.entries(routes)) {
  const page = path.slice(1) + "index.html";

  test(`${lang}: localized metadata, share image and sitemap agree`, () => {
    const html = read(page);
    assert.ok(html.includes(`<html lang="${lang}">`));
    assert.ok(html.includes(`rel="canonical" href="${domain}${path}"`));
    assert.ok(read("sitemap.xml").includes(`<loc>${domain}${path}</loc>`));
    for (const [other, url] of Object.entries(routes)) {
      assert.ok(html.includes(`hreflang="${other}" href="${domain}${url}"`));
    }
    const card = `/assets/selene-${lang}.png`;
    assert.ok(html.includes(`property="og:image" content="${domain}${card}"`));
    const image = readFileSync(`dist${card}`);
    assert.equal(image.readUInt32BE(16), 1200);
    assert.equal(image.readUInt32BE(20), 630);
  });

  test(`${lang}: all local links, fragment targets and screenshot variants exist`, () => {
    const html = read(page);
    const refs = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(m => m[1]);
    for (const [, list] of html.matchAll(/\bsrcset="([^"]+)"/g)) {
      for (const pair of list.split(",")) refs.push(pair.trim().split(" ")[0]);
    }
    for (const href of refs) {
      if (href.startsWith("#")) {
        assert.ok(html.includes(`id="${href.slice(1)}"`), href);
        continue;
      }
      const resource = new URL(href, domain + path);
      assert.equal(resource.protocol, "https:");
      if (resource.origin !== domain) continue;
      const filename = resource.pathname + (resource.pathname.endsWith("/") ? "index.html" : "");
      assert.ok(existsSync("dist" + filename), href);
    }
    assert.equal([...html.matchAll(/data-slide="/g)].length, 5);
    assert.match(html, /fetchpriority="high"/);
    assert.ok(gzipSync(html).length < 24 * 1024, "keep compressed HTML below 24 KiB");
  });

  test(`${lang}: browser policy covers every script in the built page`, () => {
    const html = read(page);
    const meta = html.match(/<meta http-equiv="content-security-policy" content="([^"]+)"/i);
    assert.ok(meta && meta.index < html.indexOf("<script"));
    const policy = meta[1];
    assert.ok(policy.includes("default-src 'none'"));
    assert.ok(policy.includes(`connect-src ${latestUrl};`));
    assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/);
    const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length > 0);
    for (const [tag, source] of scripts) {
      if (!source) {
        assert.match(tag, /src="\/_astro\//);
        continue;
      }
      const hash = createHash("sha256").update(source.replace(/\r\n?/g, "\n")).digest("base64");
      assert.ok(policy.includes(`'sha256-${hash}'`), "missing script hash");
    }
  });
}
