import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { HtmlValidate, Parser } from "html-validate";
import { channels } from "../src/lib/links.ts";
import { latestUrl } from "../src/lib/releases.ts";

const domain = "https://selene.games";
const read = file => readFileSync(`dist/${file}`, "utf8");
const routes = { en: "/", ru: "/ru/" };
const config = new HtmlValidate().getConfigForSync("dist/index.html");
const parse = html => new Parser(config).parseHtml(html);

function checkScriptPolicy(document) {
  const meta = document.querySelector('meta[http-equiv="content-security-policy"]');
  const policy = meta.getAttributeValue("content");
  const rules = policy.split(";").map(rule => rule.trim());
  assert.ok(rules.includes("default-src 'none'"));
  assert.ok(rules.includes(`connect-src ${latestUrl}`));
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/);
  const allowed = rules.find(rule => rule.startsWith("script-src ")).split(/\s+/);
  const scripts = document.querySelectorAll("script");
  assert.ok(scripts.length > 0);
  for (const script of scripts) {
    assert.ok(meta.location.offset < script.location.offset);
    if (script.hasAttribute("src")) {
      assert.match(script.getAttributeValue("src"), /^\/_astro\//);
      continue;
    }
    const source = script.textContent.replace(/\r\n?/g, "\n");
    const hash = createHash("sha256").update(source).digest("base64");
    assert.ok(allowed.includes(`'sha256-${hash}'`), "missing script hash");
  }
}

test("CSP checks include scripts with mixed-case HTML tag names", () => {
  const html = read("index.html").replace("</body>", "<ScRiPt>void 0</ScRiPt></body>");
  assert.throws(() => checkScriptPolicy(parse(html)), /missing script hash/);
});

test("Pages gets both landing pages, the domain, 404 and the existing short links", () => {
  assert.equal(read("CNAME").trim(), "selene.games");
  assert.ok(read("robots.txt").includes(`${domain}/sitemap.xml`));
  assert.equal(parse(read("404.html")).querySelector('meta[name="robots"]').getAttributeValue("content"), "noindex");
  for (const [channel, { url }] of Object.entries(channels)) {
    const doc = parse(read(`${channel}/index.html`));
    const refresh = doc.querySelector('meta[http-equiv="refresh"]');
    assert.equal(refresh.getAttributeValue("content"), `0; url=${url}`);
    assert.equal(doc.querySelector("a").getAttributeValue("href"), url);
    assert.equal(new URL(url).protocol, "https:");
  }
  assert.equal(readdirSync("dist", { recursive: true }).filter(f => f.endsWith(".html")).length, 6);
});

for (const [lang, path] of Object.entries(routes)) {
  const html = read(path.slice(1) + "index.html");
  const doc = parse(html);

  test(`${lang}: localized metadata, share image and sitemap agree`, () => {
    assert.equal(doc.querySelector("html").getAttributeValue("lang"), lang);
    assert.equal(doc.querySelector('link[rel="canonical"]').getAttributeValue("href"), domain + path);
    assert.ok(read("sitemap.xml").includes(`<loc>${domain}${path}</loc>`));
    for (const [other, url] of Object.entries(routes)) {
      const alternate = doc.querySelector(`link[hreflang="${other}"]`);
      assert.equal(alternate.getAttributeValue("href"), domain + url);
    }
    const card = `/assets/selene-${lang}.png`;
    assert.equal(doc.querySelector('meta[property="og:image"]').getAttributeValue("content"), domain + card);
    const image = readFileSync(`dist${card}`);
    assert.equal(image.readUInt32BE(16), 1200);
    assert.equal(image.readUInt32BE(20), 630);
  });

  test(`${lang}: all local links, fragment targets and screenshot variants exist`, () => {
    const refs = new Set();
    for (const attr of ["href", "src", "data-src", "srcset", "data-srcset"]) {
      for (const element of doc.querySelectorAll(`[${attr}]`)) {
        const value = element.getAttributeValue(attr);
        if (attr.endsWith("srcset")) {
          for (const pair of value.split(",")) refs.add(pair.trim().split(" ")[0]);
        } else refs.add(value);
      }
    }
    const ids = new Set(doc.querySelectorAll("[id]").map(element => element.id));
    for (const href of refs) {
      if (href.startsWith("#")) {
        assert.ok(ids.has(href.slice(1)), href);
        continue;
      }
      const resource = new URL(href, domain + path);
      assert.equal(resource.protocol, "https:");
      if (resource.origin !== domain) continue;
      const filename = resource.pathname + (resource.pathname.endsWith("/") ? "index.html" : "");
      assert.ok(existsSync("dist" + filename), href);
    }
    const screens = doc.querySelectorAll("[data-screen]");
    assert.deepEqual(screens.map(screen => screen.getAttributeValue("data-screen")),
      ["library", "themes", "worlds", "catalog", "console"]);
    for (const screen of screens) {
      const id = screen.getAttributeValue("data-screen");
      assert.ok(screen.getAttributeValue("href").startsWith(`/_astro/${id}-${lang}.`));
      assert.ok(screen.getAttributeValue("aria-label").includes(screen.getAttributeValue("data-title")));
    }
    assert.ok(doc.querySelector('img[fetchpriority="high"]'));
    assert.ok(gzipSync(html).length < 24 * 1024, "keep compressed HTML below 24 KiB");
  });

  test(`${lang}: browser policy covers every script in the built page`, () => checkScriptPolicy(doc));
}
