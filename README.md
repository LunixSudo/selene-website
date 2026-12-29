# selene.games

[Selene Launcher](https://github.com/LunixSudo/selene-launcher) for Minecraft: Java Edition.
The website is available in [English](https://selene.games/) and [Russian](https://selene.games/ru/).

Astro builds the site as static HTML, CSS and small browser scripts. GitHub Pages serves
the contents of `dist/`. Fonts and artwork are local. Basic navigation, full-size screenshots,
FAQ and the GitHub download links work with JavaScript disabled.

## Local development

Use Node.js 26 and pnpm 12.30.1 as pinned in `.node-version` and `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Run the following before pushing. The browser suite uses the bundled Chromium Headless
Shell. On a fresh Linux runner add `--with-deps` to the browser install command.

```sh
pnpm exec playwright install --only-shell chromium
pnpm verify
pnpm preview
```

`pnpm check` runs `astro sync` to generate the site types, then runs `tsc`.
The `--runExternalCode` flag lets TypeScript load `@astrojs/ts-content-mapper`
so it can check `.astro` templates and their browser scripts too.

`pnpm verify` runs that check, builds the site, validates the generated HTML,
runs the Node tests and checks both locales in Chromium with Playwright and axe.
The browser tests use the production build on `127.0.0.1:4361` and mock the release API.

## Editing the site

- The two landing pages share `src/components/Home.astro`. Edit `src/lib/en.ts` and
  `src/lib/ru.ts` together. Type checking catches missing translations and gallery entries.
- `src/lib/links.ts` defines the launcher repository and the destinations of
  `/discord/`, `/telegram/` and `/youtube/`. Keep `public/CNAME`, the canonical URLs and
  `public/sitemap.xml` aligned if the domain changes.
- `src/assets/screens/` contains 2320 × 1428 WebP captures for both languages. Use a demo
  profile with no private data. Keep the instance names in English, the second group
  collapsed, and the last row fully visible. The settings preview overlaps the lower
  right of the library, so leave the bottom quarter there free of controls and labels.
  Astro generates responsive previews. The three examples below the features load
  near the viewport. Each preview links directly to the corresponding original.
  Run `pnpm social` after changing the library screenshots, logo or landscape to refresh the
  1200 × 630 share cards in `public/assets/`. The renderer works offline.
- Onest and Pixelify Sans are bundled under the SIL Open Font License. License files
  are in `public/assets/fonts/`.

## Downloads

When the download section approaches the viewport, the page asks GitHub for the
[latest stable launcher release](https://api.github.com/repos/LunixSudo/selene-launcher/releases/latest).
No sign-in token or referrer is sent. A 404 is expected before the first release.
The test-build workflow and the full release history remain available on failure.

`src/lib/releases.ts` accepts stable `vX.Y.Z` tags and only offers uploaded, nonempty
files with the expected name and matching repository, version and URL. Keep the four
names in sync with the [launcher build workflow](https://github.com/LunixSudo/selene-launcher/blob/main/.github/workflows/build.yml).
Download links are built locally. The site does not host launcher binaries.

## Deployment

CI runs on pull requests and pushes to `main`. Branch protection requires `ok`. After the
checks pass on `main`, a separate job publishes the tested artifact to the `github-pages`
environment. The Pages source is **GitHub Actions**. Verify both languages, the short
links and the 404 page after publishing.

To roll back a site change, revert it through the checked branch workflow. For a
rollback across the Astro migration, restore the previous root-based static tree and
switch Pages back to `main` and `/`. Preserve the custom domain and HTTPS in both cases.

Please report website security problems as described in [SECURITY.md](SECURITY.md).
Launcher issues belong in the [launcher tracker](https://github.com/LunixSudo/selene-launcher/issues).

Licensed under [GPL-3.0](LICENSE).
