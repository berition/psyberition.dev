import type { AppContext, AppInstance } from "../desktop/types";
import { element, enhanceCopyBlocks } from "../shared/dom";
import { hydrateReleaseLines } from "../shared/github";

// ─── Content windows ─────────────────────────────────────────────────────────────────────────
// About, Arcessa, demiArch and Software show the same HTML the static pages are built from.

const internalRoutes: Record<string, string> = {
  "/arcessa/": "arcessa",
  "/demiarch/": "demiarch",
  "/#about": "about",
  "/#software": "software",
  "/#games": "software",
  "/#contact": "contact",
  "/#arcessa": "arcessa",
  "/#demiarch": "demiarch",
  "/dA/wiki/": "wiki",
};

export function mountContent(
  container: HTMLElement,
  html: string,
  context: AppContext,
  extra?: (root: HTMLElement) => void,
): AppInstance {
  const article = element("article", { className: "content-window", html });
  const scroller = element("div", {
    className: "content-scroll",
    attributes: { tabindex: "0" },
    children: [article],
  });
  container.append(scroller);
  enhanceCopyBlocks(article);
  hydrateReleaseLines(article);
  for (const link of article.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const href = link.getAttribute("href") ?? "";
    const route = internalRoutes[href];
    if (route) {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        context.desktop.openApp(route);
      });
    } else if (/^https?:/.test(href)) {
      link.target = "_blank";
      link.rel = "noopener";
    }
  }
  extra?.(article);
  return { focus: () => scroller.focus({ preventScroll: true }) };
}
