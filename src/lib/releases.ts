import { releases, repo } from "./links.ts";

export const latestUrl = `https://api.github.com/repos/${repo}/releases/latest`;

// Keep these in sync with selene-launcher/.github/workflows/build.yml.
export function fileNames(version: string) {
  return {
    setup: `SeleneLauncher-Windows-Setup-${version}.exe`,
    portable: `SeleneLauncher-Windows-Portable-${version}.zip`,
    appimage: `SeleneLauncher-Linux-${version}.AppImage`,
    deb: `SeleneLauncher-Linux-${version}.deb`,
  };
}

export type FileKind = keyof ReturnType<typeof fileNames>;
type Files = Partial<Record<FileKind, string>>;
type Result =
  | { status: "ready"; version: string; files: Files }
  | { status: "preview" | "offline" | "missing" };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseRelease(data: unknown): Result {
  if (
    !record(data) || data.draft !== false || data.prerelease !== false ||
    typeof data.tag_name !== "string" || !/^v(?:0|[1-9]\d{0,7})(?:\.(?:0|[1-9]\d{0,7})){2}$/.test(data.tag_name) ||
    !Array.isArray(data.assets)
  ) return { status: "offline" };

  const version = data.tag_name.slice(1);
  const files: Files = {};
  for (const [kind, name] of Object.entries(fileNames(version))) {
    // Construct links locally. A URL from the API is never a navigation target.
    const expected = `${releases}/download/${data.tag_name}/${name}`;
    const present = data.assets.some(asset =>
      record(asset) && asset.name === name && asset.state === "uploaded" &&
      typeof asset.size === "number" && Number.isSafeInteger(asset.size) && asset.size > 0 &&
      asset.browser_download_url === expected,
    );
    if (present) files[kind as FileKind] = expected;
  }
  return Object.keys(files).length ? { status: "ready", version, files } : { status: "missing" };
}

export async function latestRelease(): Promise<Result> {
  try {
    const response = await fetch(latestUrl, {
      headers: { Accept: "application/vnd.github+json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: AbortSignal.timeout(5500),
    });
    if (response.status === 404) return { status: "preview" };
    if (response.ok) return parseRelease(await response.json());
  } catch {
    // Keep the GitHub links available when offline, rate-limited or timed out.
  }
  return { status: "offline" };
}
