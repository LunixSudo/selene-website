import { latestRelease, type FileKind } from "../lib/releases.ts";
import { whenNear } from "./when-near";

const section = document.querySelector<HTMLElement>("#download")!;
const retry = section.querySelector<HTMLButtonElement>("[data-retry]")!;
const status = section.querySelector<HTMLElement>("[data-status]")!;
const action = document.querySelector<HTMLElement>("[data-action]")!;
const packages = section.querySelectorAll<HTMLAnchorElement>("[data-file]");
const testBuilds = section.querySelector<HTMLAnchorElement>("[data-builds]")!;

async function update() {
  retry.disabled = true;
  status.setAttribute("aria-busy", "true");
  const result = await latestRelease();
  status.textContent = result.status === "ready"
    ? `${status.dataset.ready} ${result.version}`
    : status.dataset[result.status]!;
  if (result.status === "ready") {
    for (const link of packages) {
      const file = result.files[link.dataset.file as FileKind];
      if (!file) continue;
      link.href = file;
      link.hidden = false;
      link.closest<HTMLElement>("[data-os]")!.hidden = false;
    }
    action.textContent = action.dataset.ready!;
    testBuilds.classList.remove("gold");
  }
  retry.hidden = result.status !== "offline";
  retry.disabled = false;
  status.removeAttribute("aria-busy");
}

retry.addEventListener("click", update);
whenNear(section, update);
