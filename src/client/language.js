// Run before the first paint. An explicit choice also works with storage disabled.
(() => {
  const url = new URL(location.href);
  const choice = url.searchParams.get("lang");
  if (choice === document.documentElement.lang) {
    // Keep the explicit query on refresh if there is nowhere else to save it.
    try { localStorage.setItem("lang", choice); } catch { return; }
    url.searchParams.delete("lang");
    history.replaceState(null, "", url);
    return;
  }
  if (document.documentElement.lang !== "en") return;
  let picked;
  try { picked = localStorage.getItem("lang"); } catch {}
  const russian = navigator.languages?.some(lang => /^(ru|uk|be|kk)\b/i.test(lang));
  if (picked === "ru" || (!picked && russian)) {
    url.pathname = "/ru/";
    location.replace(url);
  }
})();
