const header = document.querySelector("header")!;
const menu = header.querySelector("button")!;
const language = header.querySelector<HTMLAnchorElement>("[data-language]")!;
const target = new URL(language.href);

function updateLanguageLink() {
  target.hash = location.hash;
  language.href = target.href;
}

function toggleMenu(open: boolean) {
  menu.setAttribute("aria-expanded", String(open));
  header.classList.toggle("open", open);
}

menu.hidden = false;
header.classList.add("interactive");
menu.addEventListener("click", () => toggleMenu(menu.getAttribute("aria-expanded") !== "true"));
document.addEventListener("click", (event) => {
  if (!menu.contains(event.target as Node)) toggleMenu(false);
});
header.addEventListener("focusout", (event) => {
  if (!header.contains(event.relatedTarget as Node | null)) toggleMenu(false);
});
header.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && header.classList.contains("open")) {
    toggleMenu(false);
    menu.focus();
  }
});
window.addEventListener("hashchange", updateLanguageLink);
updateLanguageLink();
