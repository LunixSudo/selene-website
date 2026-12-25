import { whenNear } from "./when-near";

const dialog = document.querySelector<HTMLDialogElement>("dialog.viewer")!;
const zoom = dialog.querySelector<HTMLElement>(".zoom")!;
const picture = dialog.querySelector<HTMLElement>(".picture")!;
const magnifier = dialog.querySelector<HTMLButtonElement>("[data-zoom]")!;
const full = dialog.querySelector<HTMLAnchorElement>(".full")!;
const closeButton = dialog.querySelector<HTMLButtonElement>("[data-close]")!;
const error = dialog.querySelector<HTMLElement>(".image-error")!;
const still = matchMedia("(prefers-reduced-motion: reduce)");
let active: { link: HTMLAnchorElement; frame: HTMLElement; source: HTMLImageElement } | undefined;
let closing = false;

function preview(link: HTMLAnchorElement) {
  const template = link.querySelector("template");
  if (template) template.replaceWith(template.content);
  return link.querySelector("img")!;
}

// Measure the displayed rectangle before changing layout. An interrupted zoom
// starts from its last drawn frame, including after scrolling or dragging.
function move(from: DOMRect, duration: number, destination?: DOMRect) {
  picture.getAnimations().forEach(animation => animation.cancel());
  const box = picture.getBoundingClientRect();
  if (still.matches || !from.width || !box.width) return;
  const frames = [from, destination ?? box].map(rect => ({
    transform: `translate(${rect.left - box.left}px, ${rect.top - box.top}px) scale(${rect.width / box.width})`,
  }));
  return picture.animate(frames, {
    duration, easing: destination ? "cubic-bezier(.36,.04,.22,1)" : "cubic-bezier(.22,.74,.22,1)",
    fill: destination ? "both" : "none",
  }).finished.catch(() => {});
}

async function magnify(enabled: boolean, event?: MouseEvent) {
  const from = picture.getBoundingClientRect();
  dialog.classList.toggle("magnified", enabled);
  zoom.classList.toggle("fitting", !enabled);
  if (enabled) {
    const x = event ? (event.clientX - from.left) / from.width : .5;
    const y = event ? (event.clientY - from.top) / from.height : .5;
    zoom.scrollLeft = (zoom.scrollWidth - zoom.clientWidth) * x;
    zoom.scrollTop = (zoom.scrollHeight - zoom.clientHeight) * y;
  }
  magnifier.title = enabled ? magnifier.dataset.fit! : magnifier.dataset.magnify!;
  magnifier.setAttribute("aria-label", magnifier.title);
  await move(from, enabled ? 290 : 205);
  zoom.classList.remove("fitting");
}

// Keep the preview on screen until the full image has decoded. A response
// from a closed viewer must never replace a different screenshot.
async function loadOriginal() {
  const session = active;
  if (!session || closing) return;
  error.hidden = true;
  const image = new Image();
  image.alt = session.source.alt;
  image.src = session.link.href;
  try {
    await image.decode();
    if (active === session && !closing) picture.replaceChildren(image);
  } catch {
    if (active === session && !closing) error.hidden = false;
  }
}

function openViewer(link: HTMLAnchorElement) {
  if (active) return;
  const source = preview(link);
  const frame = link.querySelector<HTMLElement>(".capture")!;
  active = { link, frame, source };
  const from = frame.getBoundingClientRect();
  // Move the existing node, so even a cache-disabled browser paints the
  // first frame synchronously without downloading the preview twice.
  picture.replaceChildren(source);
  full.href = link.href;
  dialog.querySelector("#picture-title")!.textContent = link.dataset.title!;
  dialog.classList.toggle("has-scrollbar", document.documentElement.clientWidth < window.innerWidth);
  link.classList.add("viewing");
  dialog.showModal();
  closeButton.focus({ preventScroll: true });
  void move(from, 350);
  void loadOriginal();
}

async function closeViewer() {
  if (closing || !active) return;
  closing = true;
  error.hidden = true;
  if (dialog.classList.contains("magnified")) await magnify(false);
  dialog.classList.add("closing");
  await move(picture.getBoundingClientRect(), 245, active.frame.getBoundingClientRect());
  active.frame.prepend(active.source);
  active.link.classList.remove("viewing");
  active = undefined;
  dialog.close();
  picture.getAnimations().forEach(animation => animation.cancel());
  picture.replaceChildren();
  dialog.classList.remove("closing");
  closing = false;
}

for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-screen]")) {
  if (link.querySelector("template")) whenNear(link, () => preview(link));
  if (typeof dialog.showModal !== "function") continue;
  link.setAttribute("aria-haspopup", "dialog");
  link.addEventListener("click", event => {
    if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    openViewer(link);
  });
}

closeButton.addEventListener("click", closeViewer);
dialog.querySelector("[data-reload]")!.addEventListener("click", loadOriginal);
dialog.addEventListener("cancel", event => {
  event.preventDefault();
  void closeViewer();
});
dialog.addEventListener("click", event => {
  if (event.target === dialog) void closeViewer();
});
dialog.addEventListener("keydown", event => {
  if (!dialog.classList.contains("magnified") || !event.key.startsWith("Arrow")) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  const x = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
  const y = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
  zoom.scrollBy(x * 90, y * 90);
});

// The image can still be moving into place when a drag starts. Capture on
// the stationary viewport. Touch keeps its native momentum scrolling.
let start: { pointer: PointerEvent; left: number; top: number } | undefined;
let dragged = false;
zoom.addEventListener("pointerdown", event => {
  dragged = false;
  if (closing || event.pointerType === "touch" || event.button || !dialog.classList.contains("magnified")) return;
  start = { pointer: event, left: zoom.scrollLeft, top: zoom.scrollTop };
  zoom.setPointerCapture(event.pointerId);
});
zoom.addEventListener("pointermove", event => {
  if (!start || event.pointerId !== start.pointer.pointerId) return;
  const dx = event.clientX - start.pointer.clientX;
  const dy = event.clientY - start.pointer.clientY;
  if (!dragged && Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
  dragged = true;
  zoom.classList.add("dragging");
  zoom.scrollLeft = start.left - dx;
  zoom.scrollTop = start.top - dy;
});
zoom.addEventListener("lostpointercapture", () => {
  start = undefined;
  zoom.classList.remove("dragging");
});
zoom.addEventListener("click", event => {
  if (closing || dragged) return;
  const magnified = dialog.classList.contains("magnified");
  if (!magnified && event.target === zoom) void closeViewer();
  else void magnify(!magnified, event);
});
magnifier.addEventListener("click", () => {
  if (!closing) void magnify(!dialog.classList.contains("magnified"));
});
