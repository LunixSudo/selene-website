import assert from "node:assert/strict";
import { test } from "node:test";
import { latestRelease, latestUrl, parseRelease } from "../src/lib/releases.ts";

const repo = "https://github.com/LunixSudo/selene-launcher";
const names = {
  setup: "SeleneLauncher-Windows-Setup-1.10.2.exe",
  portable: "SeleneLauncher-Windows-Portable-1.10.2.zip",
  appimage: "SeleneLauncher-Linux-1.10.2.AppImage",
  deb: "SeleneLauncher-Linux-1.10.2.deb",
};
const file = name => ({
  name, state: "uploaded", size: 1024,
  browser_download_url: `${repo}/releases/download/v1.10.2/${name}`,
});
const published = {
  tag_name: "v1.10.2", prerelease: false, draft: false,
  assets: Object.values(names).map(file),
};

test("a stable release offers exactly the launcher's four platform packages", () => {
  const files = Object.fromEntries(Object.entries(names).map(([k, name]) =>
    [k, file(name).browser_download_url]));
  assert.deepEqual(parseRelease(published), { status: "ready", version: "1.10.2", files });
});

test("incomplete releases only offer confirmed assets", () => {
  const setup = file(names.setup);
  const assets = [null, file("notes.txt"), { ...setup, size: 0 }, file(names.deb)];
  assert.deepEqual(parseRelease({ ...published, assets }), {
    status: "ready", version: "1.10.2", files: { deb: file(names.deb).browser_download_url },
  });
});

test("unsupported versions, unfinished releases and malformed responses cannot supply downloads", () => {
  for (const tag_name of ["1.10.2", "v1", "v1.10.2-rc", "v01.10.2", "v1.10.2/other", null]) {
    assert.equal(parseRelease({ ...published, tag_name }).status, "offline");
  }
  for (const data of [null, [], {}, ...[
    { draft: true }, { prerelease: true }, { draft: undefined }, { assets: {} },
  ].map(change => ({ ...published, ...change }))]) {
    assert.deepEqual(parseRelease(data), { status: "offline" });
  }
});

test("unknown hosts, mismatched names or versions, and invalid assets stay hidden", () => {
  const setup = file(names.setup);
  for (const change of [
    { browser_download_url: "https://example.org/download" },
    { browser_download_url: file(names.portable).browser_download_url },
    { browser_download_url: setup.browser_download_url.replace("v1.10.2", "v1.9.9") },
    { browser_download_url: setup.browser_download_url + "?other=1" },
    { name: "standalone.exe" }, { size: 0 }, { size: 0.1 }, { size: "1" }, { state: "starter" },
  ]) {
    const data = { ...published, assets: [{ ...setup, ...change }] };
    assert.deepEqual(parseRelease(data), { status: "missing" });
  }
});

test("a missing first release is distinct from an unavailable or unreadable API", async t => {
  let response;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, latestUrl);
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    if (!response) throw new TypeError("no connection");
    return response;
  });
  assert.equal((await latestRelease()).status, "offline");
  for (const [status, expected] of [[404, "preview"], [403, "offline"], [429, "offline"], [503, "offline"], [200, "offline"]]) {
    response = new Response("Not JSON", { status });
    assert.equal((await latestRelease()).status, expected);
  }
  response = Response.json(published);
  assert.deepEqual(await latestRelease(), parseRelease(published));
});
