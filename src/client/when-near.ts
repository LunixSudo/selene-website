// Start a little ahead of scrolling, once for each section.
export function whenNear(element: Element, run: () => void) {
  if (typeof IntersectionObserver === "undefined") {
    run();
    return;
  }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    run();
  }, { rootMargin: "480px 0px" });
  observer.observe(element);
}
