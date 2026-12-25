const gallery = document.querySelector<HTMLElement>("[data-gallery]")!;
const choices = [...gallery.querySelectorAll<HTMLAnchorElement>("[data-slide]")];
const thumbnail = gallery.querySelector<HTMLAnchorElement>(".screen")!;
const previewSizes = thumbnail.querySelector("img")!.sizes;
const dialog = gallery.querySelector("dialog")!;
const zoom = dialog.querySelector<HTMLElement>(".zoom")!;
const full = dialog.querySelector<HTMLAnchorElement>(".full")!;
const prefersStill = matchMedia("(prefers-reduced-motion: reduce)");
let current = 0;

// Decode off-screen. A late response must never replace a more recent selection.
const requests = new WeakMap<HTMLElement, HTMLImageElement>();
function setFailure(target: HTMLElement, failed: boolean) {
  target.querySelector<HTMLElement>(".image-error")!.hidden = !failed;
  target.removeAttribute("aria-busy");
}

const first = thumbnail.querySelector("img")!;
first.addEventListener("error", () => {
  if (!requests.has(thumbnail)) setFailure(thumbnail, true);
});
if (first.complete && !first.naturalWidth) setFailure(thumbnail, true);

async function paint(target: HTMLElement, link: HTMLAnchorElement) {
  const image = new Image(1160, 714);
  image.alt = link.dataset.alt!;
  requests.set(target, image);
  target.setAttribute("aria-busy", "true");
  if (target === thumbnail) {
    image.sizes = previewSizes;
    image.srcset = link.dataset.srcset!;
    image.src = link.dataset.src!;
  } else {
    image.src = link.href;
  }
  try {
    await image.decode();
  } catch {
    if (requests.get(target) === image) setFailure(target, true);
    return;
  }
  if (requests.get(target) !== image) return;
  setFailure(target, false);
  const previous = target.querySelector("img:last-of-type");
  if (previous) previous.after(image);
  else target.prepend(image);
  if (previous && !prefersStill.matches) {
    await image.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 205, easing: "ease-out",
    }).finished.catch(() => {});
  }
  previous?.remove();
}

function showFull(link: HTMLAnchorElement) {
  full.href = link.href;
  dialog.querySelector("#slide-title")!.textContent = link.textContent;
  dialog.querySelector("[data-position]")!.textContent = `${current + 1} / ${choices.length}`;
  void paint(zoom, link);
}

function select(index: number) {
  const next = (index + choices.length) % choices.length;
  if (current === next && !gallery.querySelector(".image-error:not([hidden])")) return;
  current = next;
  const link = choices[current]!;
  choices.forEach((item, i) => {
    if (i === current) item.setAttribute("aria-current", "true");
    else item.removeAttribute("aria-current");
  });
  const title = `${thumbnail.dataset.enlarge} · ${link.textContent}`;
  thumbnail.href = link.href;
  thumbnail.setAttribute("aria-label", title);
  gallery.querySelector("[data-announce]")!.textContent = link.textContent;
  void paint(thumbnail, link);
  if (dialog.open) showFull(link);
}

function plainClick(event: MouseEvent) {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
}
choices.forEach((link, index) => {
  link.addEventListener("click", event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    select(index);
  });
});
gallery.querySelectorAll<HTMLButtonElement>("[data-shift]").forEach(button => {
  button.hidden = false;
  button.addEventListener("click", () => select(current + Number(button.dataset.shift)));
});
gallery.classList.add("ready");

thumbnail.addEventListener("click", event => {
  if (!plainClick(event) || !dialog.showModal) return;
  event.preventDefault();
  const preview = thumbnail.querySelector<HTMLImageElement>("img:last-of-type");
  if (preview?.naturalWidth && preview.alt === choices[current]!.dataset.alt) {
    const placeholder = new Image();
    placeholder.src = preview.currentSrc;
    placeholder.alt = preview.alt;
    zoom.prepend(placeholder);
  }
  showFull(choices[current]!);
  dialog.classList.toggle("has-scrollbar", document.documentElement.clientWidth < window.innerWidth);
  dialog.showModal();
  dialog.querySelector<HTMLButtonElement>("[data-close]")!.focus();
});
dialog.querySelector("[data-close]")!.addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  requests.delete(zoom);
  setFailure(zoom, false);
  zoom.querySelectorAll("img").forEach(image => image.remove());
});

gallery.addEventListener("keydown", event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  switch (event.key) {
    case "ArrowLeft": select(current - 1); break;
    case "ArrowRight": select(current + 1); break;
    case "Home": select(0); break;
    case "End": select(choices.length - 1); break;
    default: return;
  }
  event.preventDefault();
  if (document.activeElement?.hasAttribute("data-slide")) choices[current]?.focus();
});

for (const area of [thumbnail, zoom]) {
  let start: Touch | undefined;
  area.addEventListener("touchstart", event => {
    start = event.touches.length === 1 ? event.touches[0] : undefined;
  }, { passive: true });
  area.addEventListener("touchcancel", () => { start = undefined; });
  area.addEventListener("touchend", event => {
    const end = event.changedTouches[0];
    if (!start || !end || end.identifier !== start.identifier) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) > Math.max(45, 1.65 * Math.abs(dy))) {
      if (event.cancelable) event.preventDefault();
      select(current + (dx < 0 ? 1 : -1));
    }
    start = undefined;
  });
}
