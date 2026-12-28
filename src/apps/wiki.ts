import type { AppInstance } from "../desktop/types";
import { element } from "../shared/dom";

// ─── demiArch wiki ───────────────────────────────────────────────────────────────────────────
// Shows the demiArch docs wiki, served from this site at /dA/wiki/, inside the app, with a
// small toolbar that opens the same page in its own tab.

const wikiPath = "/dA/wiki/";

export function mountWiki(container: HTMLElement): AppInstance {
  const openLink = element("a", {
    className: "wiki-app-open",
    text: "Open in new tab",
    attributes: {
      href: wikiPath,
      target: "_blank",
      rel: "noopener",
      "aria-label": "Open the demiArch wiki in a new tab",
    },
  });
  const toolbar = element("div", {
    className: "wiki-app-toolbar",
    children: [element("span", { className: "wiki-app-address", text: wikiPath }), openLink],
  });
  const loading = element("p", {
    className: "wiki-app-loading",
    text: "Loading the demiArch wiki…",
    attributes: { role: "status" },
  });
  const frame = element("iframe", {
    className: "wiki-app-frame",
    attributes: { src: wikiPath, title: "demiArch wiki" },
  });
  frame.addEventListener("load", () => loading.remove());
  const view = element("div", {
    className: "wiki-app-view",
    children: [loading, frame],
  });
  const root = element("div", { className: "wiki-app", children: [toolbar, view] });
  container.append(root);
  return {
    focus: () => frame.focus({ preventScroll: true }),
    destroy: () => root.remove(),
  };
}
