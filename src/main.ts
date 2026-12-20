// ─── psyberition.dev ─────────────────────────────────────────────────────────────────────────
// The page is plain, crawlable HTML first. With JavaScript on, a demiArch desktop boots over it
// (or, on a phone, an Arcessa-style home screen). ?plain keeps the plain page.

const host = document.getElementById("os-root");
const parameters = new URLSearchParams(location.search);
const hashRoutes: Record<string, string> = {
  "#about": "about",
  "#arcessa": "arcessa",
  "#demiarch": "demiarch",
  "#software": "software",
  "#games": "software",
  "#contact": "contact",
};
const deepLink = document.body.dataset.deepLink || hashRoutes[location.hash] || "";
const phoneQuery = matchMedia("(max-width: 800px)");

function addBootLink(): void {
  const link = document.createElement("a");
  link.className = "boot-again";
  link.href = location.pathname;
  link.textContent = "Boot demiArch";
  document.body.append(link);
}

if (!host || parameters.has("plain")) {
  addBootLink();
} else {
  document.documentElement.classList.add("os-loading");
  const start = phoneQuery.matches
    ? import("./mobile/launcher").then((module) => module.startMobile(host, deepLink))
    : import("./desktop/session").then((module) => module.startSession(host, deepLink));
  void start.finally(() => document.documentElement.classList.remove("os-loading"));
  // Crossing the phone width starts the other shell; state is in localStorage anyway.
  phoneQuery.addEventListener("change", () => location.reload());
}

// Pause CSS animations while the tab is hidden, so a background tab costs nothing.
const syncHidden = () =>
  document.documentElement.classList.toggle("page-hidden", document.hidden);
document.addEventListener("visibilitychange", syncHidden);
syncHidden();
