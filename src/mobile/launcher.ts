import { apps, findApp } from "../apps/registry";
import type { AppInstance, DesktopApi, NotificationRequest } from "../desktop/types";
import { appIcon, type IconName } from "../shared/brand";
import { element } from "../shared/dom";
import { cssCurves, reducedMotion } from "../shared/motion";
import { preferences, updatePreferences } from "../shared/preferences";
import { restoreWallpaper } from "../theme/wallpapers";
import "../styles/mobile.css";

// ─── Arcessa-style home screen ───────────────────────────────────────────────────────────────
// On phones the desktop becomes PSY's own launcher: a grid of wide tiles that you arrange
// yourself (press, hold and drag), a search bar at the bottom within thumb reach, and a round
// button beside it for the A to Z drawer. Tiles open each app full screen.

interface Tile {
  id: string;
  name: string;
  icon: IconName;
  wide?: boolean;
}

const defaultTiles: Tile[] = [
  { id: "about", name: "About PSYberition", icon: "about", wide: true },
  { id: "arcessa", name: "Arcessa", icon: "arcessa" },
  { id: "demiarch", name: "demiArch", icon: "demiarch" },
  { id: "terminal", name: "Terminal", icon: "terminal" },
  { id: "games", name: "Games", icon: "games" },
  { id: "contact", name: "Contact", icon: "contact" },
  { id: "wallpapers", name: "Wallpaper", icon: "wallpapers" },
];

// Android-style status icons drawn as SVG. The Nerd Font glyphs used before are wider than
// their advance in the subset Maple Mono NF, and Chrome draws them as missing-glyph boxes.
const statusIcons =
  '<svg viewBox="0 0 70 16" aria-hidden="true">' +
  '<path fill="currentColor" d="M1 13h2.4V9.6H1zm4.2 0h2.4V7h-2.4zm4.2 0h2.4V4.4H9.4z' +
  'm4.2 0h2.4V1.8h-2.4z"/>' +
  '<path fill="currentColor" d="M27.5 13.6 19.6 5.9a11.2 11.2 0 0 1 15.8 0z' +
  'm-5.2-7.3a8.6 8.6 0 0 1 10.4 0l-1.5 1.5a6.5 6.5 0 0 0-7.4 0z"/>' +
  '<rect x="44" y="3" width="22" height="10" rx="2.6" fill="none" stroke="currentColor" ' +
  'stroke-opacity=".55" stroke-width="1.2"/>' +
  '<rect x="45.8" y="4.8" width="18.4" height="6.4" rx="1.4" fill="currentColor"/>' +
  '<path fill="currentColor" fill-opacity=".55" d="M67.4 6.2v3.6a1.9 1.9 0 0 0 0-3.6z"/>' +
  "</svg>";

const tileColors = [
  "primary",
  "tertiary",
  "secondary",
  "on-primary-container",
  "on-tertiary-container",
  "on-secondary-container",
];

export function startMobile(host: HTMLElement, deepLink: string): void {
  host.hidden = false;
  document.body.classList.add("os-active", "mobile-active");
  const staticPage = document.getElementById("static-page");
  if (staticPage) staticPage.inert = true;
  void restoreWallpaper();

  const saved = preferences().launcherOrder;
  const tiles = [...defaultTiles].sort((first, second) => {
    const firstIndex = saved.indexOf(first.id);
    const secondIndex = saved.indexOf(second.id);
    return (firstIndex < 0 ? 99 : firstIndex) - (secondIndex < 0 ? 99 : secondIndex);
  });

  const clock = element("span", { className: "phone-clock" });
  const statusBar = element("div", {
    className: "phone-status",
    attributes: { "aria-hidden": "true" },
    children: [
      clock,
      element("span", { className: "phone-icons", html: statusIcons }),
    ],
  });
  const updateClock = () => {
    clock.textContent = new Date().toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  };
  updateClock();
  setInterval(updateClock, 15000);

  const grid = element("div", {
    className: "arcessa-grid",
    attributes: { role: "list", "aria-label": "Home" },
  });
  const search = element("input", {
    className: "arcessa-search",
    attributes: {
      type: "search",
      placeholder: "Search apps and contacts",
      "aria-label": "Search apps",
      enterkeyhint: "go",
    },
  });
  const drawerButton = element("button", {
    className: "arcessa-drawer-button",
    attributes: { type: "button", "aria-label": "All apps, A to Z" },
    html:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h4v4H4z' +
      "m6 0h4v4h-4zm6 0h4v4h-4zM4 10h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4zM4 16h4v4H4zm6 0h4v4h-4z" +
      'm6 0h4v4h-4z"/></svg>',
  });
  const dock = element("div", { className: "arcessa-dock", children: [search, drawerButton] });
  const home = element("main", {
    className: "phone-home",
    attributes: { "aria-label": "PSYberition, an Arcessa-style home screen" },
    children: [
      statusBar,
      element("h1", { className: "visually-hidden", text: "PSYberition" }),
      grid,
      dock,
    ],
  });
  const views = element("div", { className: "phone-views" });
  const toast = element("div", {
    className: "phone-toast",
    attributes: { role: "status", "aria-live": "polite" },
  });
  const phone = element("div", { className: "phone", children: [home, views, toast] });
  host.append(phone);

  // ─── Full-screen views ─────────────────────────────────────────────────────────────────────

  let openView: { element: HTMLElement; instance: AppInstance | null } | null = null;

  const showToast = (request: NotificationRequest) => {
    toast.replaceChildren(
      element("strong", { text: request.summary }),
      request.body ? element("span", { text: request.body }) : "",
      ...(request.actions ?? []).map((action) =>
        element("a", {
          className: "phone-toast-action",
          text: action.label,
          attributes: { href: action.href ?? "#" },
        }),
      ),
    );
    toast.classList.add("visible");
    const timeout = request.timeout === 0 ? 9000 : (request.timeout ?? 4000);
    setTimeout(() => toast.classList.remove("visible"), timeout);
  };

  const api: DesktopApi = {
    openApp: (id) => open(id),
    notify: showToast,
    mode: () => "standard",
    setMode: () => undefined,
    logout: () => closeView(),
    reboot: () => location.reload(),
    shutdown: () => (location.href = "/?plain"),
    openLauncher: () => closeView(),
    showCheatSheet: () => undefined,
    listWindows: () => [],
    switchWorkspace: () => undefined,
    pluginEnabled: () => false,
    setPluginEnabled: () => undefined,
    wobbleEnabled: () => false,
    setWobbleEnabled: () => undefined,
    onPluginsChange: () => () => undefined,
  };

  const closeView = (fromHistory = false) => {
    const current = openView;
    if (!current) return;
    openView = null;
    current.instance?.destroy?.();
    const done = () => current.element.remove();
    if (reducedMotion()) done();
    else
      current.element
        .animate([{ transform: "none" }, { transform: "translateY(100%)" }], {
          duration: 260,
          easing: cssCurves.easeOutQuint,
        })
        .finished.then(done, done);
    if (!fromHistory && history.state?.view) history.back();
    home.inert = false;
  };

  function open(id: string): void {
    if (id === "contact") {
      showToast({
        appName: "PSYberition",
        summary: "Get in touch",
        timeout: 0,
        actions: [
          { label: "GitHub", href: "https://github.com/PSYberition" },
          { label: "dev@berition.com", href: "mailto:dev@berition.com" },
        ],
      });
      return;
    }
    const app = findApp(id);
    if (!app) return;
    if (openView) closeView(true);
    const back = element("button", {
      className: "phone-back",
      attributes: { type: "button", "aria-label": "Back to home" },
      text: "\u2190",
    });
    const body = element("div", { className: "phone-view-body" });
    const view = element("section", {
      className: `phone-view app-${app.id}`,
      attributes: { "aria-label": app.name, role: "dialog", "aria-modal": "true" },
      children: [
        element("header", {
          className: "phone-view-header",
          children: [back, element("h2", { text: app.name })],
        }),
        body,
      ],
    });
    back.addEventListener("click", () => closeView());
    views.append(view);
    openView = { element: view, instance: null };
    home.inert = true;
    history.pushState({ view: id }, "", app.path ?? location.pathname);
    if (!reducedMotion()) {
      view.animate([{ transform: "translateY(100%)" }, { transform: "none" }], {
        duration: 320,
        easing: cssCurves.easeOutQuint,
      });
    }
    const current = openView;
    void Promise.resolve(
      app.mount(body, {
        desktop: api,
        windowId: 0,
        setTitle: () => undefined,
        close: () => closeView(),
        argument: id === "terminal" ? "arcessa-fetch" : undefined,
      }),
    ).then((instance) => {
      current.instance = instance;
    });
    back.focus({ preventScroll: true });
  }
  addEventListener("popstate", () => closeView(true));

  // ─── Tiles, with press-hold-drag to rearrange ──────────────────────────────────────────────

  const render = (filter = "") => {
    const tileInRightColumn = (tile: Tile) => {
      if (tile.wide) {
        column = 0;
        return true;
      }
      const right = column % 2 === 1;
      column += 1;
      return right;
    };
    const query = filter.trim().toLowerCase();
    let column = 0;
    grid.replaceChildren(
      ...tiles.map((tile, index) => {
        const button = element("button", {
          className: `arcessa-tile${tile.wide ? " wide" : ""}${
            tileInRightColumn(tile) ? " mirrored" : ""
          }`,
          attributes: { type: "button", role: "listitem", "data-tile": tile.id },
          children: [
            element("span", {
              className: "arcessa-tile-icon",
              html: appIcon(tile.icon, "app-icon"),
            }),
            element("span", { className: "arcessa-tile-label", text: tile.name }),
          ],
        });
        button.style.setProperty("--tile", `var(--${tileColors[index % tileColors.length]})`);
        if (query && !tile.name.toLowerCase().includes(query) && !tile.id.includes(query)) {
          button.classList.add("dimmed");
        }
        button.addEventListener("click", () => {
          if (!button.classList.contains("was-dragged")) open(tile.id);
        });
        wireDrag(button, tile);
        return button;
      }),
    );
  };

  const wireDrag = (button: HTMLElement, tile: Tile) => {
    let timer = 0;
    let dragging = false;
    let startY = 0;
    let startX = 0;
    button.addEventListener("pointerdown", (event) => {
      startX = event.clientX;
      startY = event.clientY;
      button.classList.remove("was-dragged");
      timer = window.setTimeout(() => {
        dragging = true;
        button.classList.add("lifted", "was-dragged");
        button.setPointerCapture(event.pointerId);
        navigator.vibrate?.(12);
      }, 380);
    });
    button.addEventListener("pointermove", (event) => {
      if (!dragging) {
        if (Math.hypot(event.clientX - startX, event.clientY - startY) > 10)
          clearTimeout(timer);
        return;
      }
      event.preventDefault();
      button.style.transform =
        `translate(${event.clientX - startX}px, ${event.clientY - startY}px)` + " scale(1.04)";
      const over = document
        .elementsFromPoint(event.clientX, event.clientY)
        .find(
          (node) =>
            node instanceof HTMLElement && node.dataset.tile && node.dataset.tile !== tile.id,
        ) as HTMLElement | undefined;
      grid
        .querySelectorAll(".drop-target")
        .forEach((node) => node.classList.remove("drop-target"));
      over?.classList.add("drop-target");
    });
    const finish = (event: PointerEvent) => {
      clearTimeout(timer);
      if (!dragging) return;
      dragging = false;
      const over = document
        .elementsFromPoint(event.clientX, event.clientY)
        .find(
          (node) =>
            node instanceof HTMLElement && node.dataset.tile && node.dataset.tile !== tile.id,
        ) as HTMLElement | undefined;
      if (over) {
        const from = tiles.findIndex((entry) => entry.id === tile.id);
        const to = tiles.findIndex((entry) => entry.id === over.dataset.tile);
        const [moved] = tiles.splice(from, 1);
        if (moved) tiles.splice(to, 0, moved);
        for (const entry of tiles) entry.wide = false;
        const first = tiles[0];
        if (first) first.wide = true;
        updatePreferences({ launcherOrder: tiles.map((entry) => entry.id) });
      }
      render(search.value);
    };
    button.addEventListener("pointerup", finish);
    button.addEventListener("pointercancel", finish);
    button.addEventListener("contextmenu", (event) => event.preventDefault());
  };

  search.addEventListener("input", () => render(search.value));
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const query = search.value.trim().toLowerCase();
    const match = tiles.find((tile) => tile.name.toLowerCase().includes(query));
    if (match) open(match.id);
  });

  drawerButton.addEventListener("click", () => {
    const list = element("ul", { className: "arcessa-drawer-list" });
    const sorted = [...apps]
      .filter((app) => app.id !== "keys" && app.id !== "plugins")
      .sort((first, second) => first.name.localeCompare(second.name));
    for (const app of sorted) {
      const item = element("button", {
        className: "arcessa-drawer-item",
        attributes: { type: "button" },
        children: [
          element("span", { html: appIcon(app.icon, "app-icon") }),
          element("span", { text: app.name }),
        ],
      });
      item.addEventListener("click", () => {
        sheet.remove();
        open(app.id);
      });
      list.append(element("li", { children: [item] }));
    }
    const sheet = element("div", {
      className: "arcessa-drawer",
      attributes: { role: "dialog", "aria-label": "All apps" },
      children: [list],
    });
    sheet.addEventListener("click", (event) => {
      if (event.target === sheet) sheet.remove();
    });
    phone.append(sheet);
  });

  render();
  if (deepLink) open(deepLink);
}
