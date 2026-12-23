import { apps, findApp } from "../apps/registry";
import type { AppInstance, DesktopApi, NotificationRequest } from "../desktop/types";
import { appIcon, type IconName } from "../shared/brand";
import { element } from "../shared/dom";
import { cssCurves, reducedMotion } from "../shared/motion";
import { preferences, updatePreferences } from "../shared/preferences";
import { applyViewHintPreference, createViewHint } from "../shared/view-hint";
import { onPaletteChange } from "../theme/palette";
import { activeWallpaper, onWallpaperChange, restoreWallpaper } from "../theme/wallpapers";
import "../styles/mobile.css";

// ─── Arcessa Grid home ──────────────────────────────────────────────────────────────────────
// On phones the desktop becomes PSY's own launcher, laid out like Arcessa's default Grid home:
// a 4 by 5 grid filled from the bottom row (slot 0 at the bottom right, the thumb side), a
// favorites dock, a search bar within thumb reach and a round drawer button beside it. The
// site's
// sections stand in for apps. Cards use the old mockup's adaptive colors: each card is filled
// with its own icon's background, and only the glyph is drawn on it.

interface Tile {
  id: string;
  name: string;
  icon: IconName;
}

// The home grid, filled from the bottom right: Arcessa, demiArch and Terminal.
const homeDefaults: Tile[] = [
  { id: "arcessa", name: "Arcessa", icon: "arcessa" },
  { id: "demiarch", name: "demiArch", icon: "demiarch" },
  { id: "terminal", name: "Terminal", icon: "terminal" },
];

// The favorites dock, filled from the thumb side: Software, About and Contact.
const dockDefaults: Tile[] = [
  { id: "software", name: "Software", icon: "software" },
  { id: "about", name: "About PSYberition", icon: "about" },
  { id: "contact", name: "Contact", icon: "contact" },
];

// Reachable from the long-press menu and the drawer, not placed on the home grid.
const wallpaperTile: Tile = { id: "wallpapers", name: "Wallpaper", icon: "wallpapers" };

const allTiles: Tile[] = [...homeDefaults, ...dockDefaults, wallpaperTile];
const tileById = (id: string) => allTiles.find((tile) => tile.id === id);

/** Short names shown under home icons; the full name stays the accessible name. */
const shortNames: Record<string, string> = { about: "About" };
const shortName = (tile: Tile) => shortNames[tile.id] ?? tile.name;

const homeColumns = 4;
const homeRows = 5;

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

// Arcessa's split drawer/settings glyph: a 3x3 grid of rounded squares at the upper left and an
// 8-tooth cog at the lower right, split by a transparent 45-degree band.
const gridCells = [0, 1, 2]
  .flatMap((row) =>
    [0, 1, 2].map(
      (column) =>
        '<rect x="' +
        (2.6016 + column * 6.7969).toFixed(4) +
        '" y="' +
        (2.6016 + row * 6.7969).toFixed(4) +
        '" width="5.2266" height="5.2266" rx="1.0312"/>',
    ),
  )
  .join("");
const cogPath =
  "M18.945,10.381L21.251,10.69L21.251,13.263L18.945,13.572A7.148,7.148 0 0,1 18.032,15.775" +
  "L19.445,17.625L17.625,19.445L15.775,18.032A7.148,7.148 0 0,1 13.572,18.945L13.263,21.251" +
  "L10.69,21.251L10.381,18.945A7.148,7.148 0 0,1 8.178,18.032L6.329,19.445L4.509,17.625" +
  "L5.921,15.775A7.148,7.148 0 0,1 5.009,13.572L2.702,13.263L2.702,10.69L5.009,10.381" +
  "A7.148,7.148 0 0,1 5.921,8.178L4.509,6.329L6.329,4.509L8.178,5.921A7.148,7.148 0 0,1 " +
  "10.381,5.009L10.69,2.702L13.263,2.702L13.572,5.009A7.148,7.148 0 0,1 15.775,5.921" +
  "L17.625,4.509" +
  "L19.445,6.329" +
  "L18.032,8.178A7.148,7.148 0 0,1 18.945,10.381Z" +
  "M14.906,11.977A2.93,2.93 0 1,1 9.047,11.977A2.93,2.93 0 1,1 14.906,11.977Z";
const splitDrawerIcon =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><defs>' +
  '<clipPath id="arcessa-grid-half"><path d="M0 0H22.859L0 22.859Z"/></clipPath>' +
  '<clipPath id="arcessa-cog-half"><path d="M24 1.047V24H1.047Z"/></clipPath></defs>' +
  '<g fill="currentColor" clip-path="url(#arcessa-grid-half)">' +
  gridCells +
  '</g><path fill="currentColor" fill-rule="evenodd" clip-path="url(#arcessa-cog-half)" d="' +
  cogPath +
  '"/></svg>';

// ─── Grouped rounding ───────────────────────────────────────────────────────────────────────
// Touching cards form one group: a corner is large (20px) where it faces out of its group and
// small (6px) where the card shares an edge with a neighbour above, below, left or right.

const outerCornerRadius = "20px";
const innerCornerRadius = "6px";

interface TileCorners {
  topLeft: boolean;
  topRight: boolean;
  bottomLeft: boolean;
  bottomRight: boolean;
}

// ─── Adaptive cards ─────────────────────────────────────────────────────────────────────────
// Arcessa's "Adaptive" card background fills each app card with its icon's background colour
// and draws the icon as its glyph alone. The label is near-black or white, whichever has more
// contrast against that fill. Here each tile takes the background colour of its own icon.

const iconBackgrounds: Record<string, string> = {
  about: "var(--primary-container)",
  arcessa: "#b3c5ff",
  demiarch: "#111111",
  terminal: "#1b1b26",
  software: "#478cbf",
  contact: "var(--tertiary)",
  wallpapers: "var(--secondary-container)",
};

const darkCardLabel = "#111111";
const lightCardLabel = "#ffffff";

function relativeLuminance([red, green, blue]: number[]): number {
  const linear = (channel: number) => {
    const scaled = channel / 255;
    return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

function contrastRatio(first: number[], second: number[]): number {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

const darkLabelRgb = [17, 17, 17];
const lightLabelRgb = [255, 255, 255];

/** Picks the label colour for a card fill, given the fill as a computed "rgb(...)" string. */
function labelColorOn(computedFill: string): string {
  const fill = (computedFill.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  if (fill.length < 3) return lightCardLabel;
  return contrastRatio(darkLabelRgb, fill) >= contrastRatio(lightLabelRgb, fill)
    ? darkCardLabel
    : lightCardLabel;
}

function cardCorners(
  above: boolean,
  below: boolean,
  left: boolean,
  right: boolean,
): TileCorners {
  return {
    topLeft: !above && !left,
    topRight: !above && !right,
    bottomLeft: !below && !left,
    bottomRight: !below && !right,
  };
}

function cornerRadius(corners: TileCorners): string {
  const radius = (large: boolean) => (large ? outerCornerRadius : innerCornerRadius);
  return (
    radius(corners.topLeft) +
    " " +
    radius(corners.topRight) +
    " " +
    radius(corners.bottomRight) +
    " " +
    radius(corners.bottomLeft)
  );
}

/** Grid position of a slot: slots fill the bottom row first, from the right (thumb side). */
function slotPosition(slot: number): { row: number; column: number } {
  return {
    row: homeRows - 1 - Math.floor(slot / homeColumns),
    column: homeColumns - 1 - (slot % homeColumns),
  };
}

function homeCorners(slots: number[]): TileCorners[] {
  const occupied = new Set(
    slots.map((slot) => slotPosition(slot)).map((p) => p.row + ":" + p.column),
  );
  return slots.map((slot) => {
    const { row, column } = slotPosition(slot);
    const has = (r: number, c: number) => occupied.has(r + ":" + c);
    return cardCorners(
      has(row - 1, column),
      has(row + 1, column),
      has(row, column - 1),
      has(row, column + 1),
    );
  });
}

/** Orders saved items by the stored order; new items keep their default place. */
function ordered(defaults: Tile[], saved: string[]): Tile[] {
  return [...defaults].sort((first, second) => {
    const firstIndex = saved.indexOf(first.id);
    const secondIndex = saved.indexOf(second.id);
    return (firstIndex < 0 ? 99 : firstIndex) - (secondIndex < 0 ? 99 : secondIndex);
  });
}

export function startMobile(host: HTMLElement, deepLink: string): void {
  host.hidden = false;
  document.body.classList.add("os-active", "mobile-active");
  const staticPage = document.getElementById("static-page");
  if (staticPage) staticPage.inert = true;
  void restoreWallpaper();

  const saved = preferences().launcherOrder;
  const homeTiles = ordered(homeDefaults, saved);
  const dockTiles = ordered(dockDefaults, saved);

  const clock = element("span", { className: "phone-clock" });
  const statusBar = element("div", {
    className: "phone-status",
    attributes: { "aria-hidden": "true" },
    children: [clock, element("span", { className: "phone-icons", html: statusIcons })],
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
  const favorites = element("div", {
    className: "arcessa-favorites",
    attributes: { role: "list", "aria-label": "Favorites" },
  });
  const historyPanel = element("div", {
    className: "arcessa-history",
    attributes: { role: "region", "aria-label": "History", hidden: "" },
  });
  const search = element("input", {
    className: "arcessa-search",
    attributes: {
      type: "search",
      placeholder: "Search apps",
      "aria-label": "Search apps",
      enterkeyhint: "go",
    },
  });
  const drawerButton = element("button", {
    className: "arcessa-drawer-button",
    attributes: { type: "button", "aria-label": "App drawer" },
    html: splitDrawerIcon,
  });
  const dock = element("div", { className: "arcessa-dock", children: [search, drawerButton] });
  // One home page, so no page dots; the 14px gap above the search bar stays.
  const dotsGap = element("div", {
    className: "arcessa-dots-gap",
    attributes: { "aria-hidden": "true" },
  });
  const home = element("main", {
    className: "phone-home",
    attributes: { "aria-label": "PSYberition, an Arcessa-style home screen" },
    children: [
      statusBar,
      element("h1", { className: "visually-hidden", text: "PSYberition" }),
      grid,
      favorites,
      historyPanel,
      dotsGap,
      dock,
    ],
  });
  const views = element("div", { className: "phone-views" });
  const toast = element("div", {
    className: "phone-toast",
    attributes: { role: "status", "aria-live": "polite" },
  });
  const phone = element("div", {
    className: "phone",
    children: [home, createViewHint("phone"), views, toast],
  });
  host.append(phone);
  applyViewHintPreference();

  // The chosen wallpaper, full-bleed behind the phone.
  const paintWallpaper = () => {
    const url = activeWallpaper().url.replace(/["\\]/g, encodeURIComponent);
    phone.style.setProperty("--phone-wallpaper", 'url("' + url + '")');
  };
  paintWallpaper();
  onWallpaperChange(paintWallpaper);

  // ─── Full-screen views ─────────────────────────────────────────────────────────────────────

  let openView: { element: HTMLElement; instance: AppInstance | null } | null = null;
  // Recently opened sections, newest first, shown as the history.
  const recent: string[] = [];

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
    hideHistory();
    closeMenu();
    if (tileById(id)) {
      const index = recent.indexOf(id);
      if (index >= 0) recent.splice(index, 1);
      recent.unshift(id);
    }
    if (id === "contact") {
      showToast({
        appName: "PSYberition",
        summary: "Get in touch",
        timeout: 0,
        actions: [
          { label: "GitHub", href: "https://github.com/berition" },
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
      className: "phone-view app-" + app.id,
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

  // ─── Home grid, favorites dock, with press-hold-drag to rearrange ──────────────────────────

  const saveOrder = () =>
    updatePreferences({ launcherOrder: [...homeTiles, ...dockTiles].map((tile) => tile.id) });

  const renderHome = () => {
    const slots = homeTiles.map((_, index) => index);
    const corners = homeCorners(slots);
    grid.querySelectorAll(".arcessa-cell").forEach((node) => node.remove());
    grid.append(
      ...homeTiles.map((tile, index) => {
        const { row, column } = slotPosition(index);
        const button = element("button", {
          className: "arcessa-cell arcessa-tile",
          attributes: {
            type: "button",
            role: "listitem",
            "data-tile": tile.id,
            "aria-label": tile.name,
          },
          children: [
            element("span", {
              className: "arcessa-tile-icon",
              html: appIcon(tile.icon, "app-icon"),
            }),
            element("span", {
              className: "arcessa-tile-label",
              text: shortName(tile),
              attributes: { "aria-hidden": "true" },
            }),
          ],
        });
        button.style.gridRow = String(row + 1);
        button.style.gridColumn = String(column + 1);
        button.style.borderRadius = cornerRadius(corners[index]);
        button.style.setProperty("--tile", iconBackgrounds[tile.icon] ?? "var(--primary)");
        button.addEventListener("click", () => {
          if (!button.classList.contains("was-dragged")) open(tile.id);
        });
        wireDrag(button, tile, homeTiles);
        return button;
      }),
    );
  };

  // Arcessa's default dock on a phone: one row of 5 card slots.
  const dockSlots = 5;

  const renderDock = () => {
    favorites.replaceChildren(
      ...dockTiles.map((tile, index) => {
        const button = element("button", {
          className: "arcessa-favorite",
          attributes: {
            type: "button",
            role: "listitem",
            "data-tile": tile.id,
            "aria-label": tile.name,
            title: tile.name,
          },
          children: [
            element("span", {
              className: "arcessa-favorite-icon",
              html: appIcon(tile.icon, "app-icon"),
            }),
          ],
        });
        // Slot 0 is the thumb corner (right by default), so later favorites sit to its left.
        button.style.gridRow = "1";
        button.style.setProperty("--tile", iconBackgrounds[tile.icon] ?? "var(--primary)");
        button.style.gridColumn = String(dockSlots - index);
        button.style.borderRadius = cornerRadius(
          cardCorners(false, false, index < dockTiles.length - 1, index > 0),
        );
        button.addEventListener("click", () => {
          if (!button.classList.contains("was-dragged")) open(tile.id);
        });
        wireDrag(button, tile, dockTiles);
        return button;
      }),
    );
  };

  // Labels and glyphs follow each adaptive fill; read the fills once the cards are in the page.
  const paintCardLabels = () => {
    for (const card of home.querySelectorAll<HTMLElement>(".arcessa-tile, .arcessa-favorite")) {
      const label = labelColorOn(getComputedStyle(card).backgroundColor);
      card.style.setProperty("--tile-label", label);
    }
  };

  const render = () => {
    renderHome();
    renderDock();
    paintCardLabels();
  };

  const wireDrag = (button: HTMLElement, tile: Tile, group: Tile[]) => {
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
    const targetAt = (event: PointerEvent) =>
      document
        .elementsFromPoint(event.clientX, event.clientY)
        .find(
          (node) =>
            node instanceof HTMLElement &&
            node.dataset.tile &&
            node.dataset.tile !== tile.id &&
            group.some((entry) => entry.id === node.dataset.tile),
        ) as HTMLElement | undefined;
    button.addEventListener("pointermove", (event) => {
      if (!dragging) {
        if (Math.hypot(event.clientX - startX, event.clientY - startY) > 10)
          clearTimeout(timer);
        return;
      }
      event.preventDefault();
      button.style.transform =
        "translate(" +
        (event.clientX - startX) +
        "px, " +
        (event.clientY - startY) +
        "px) scale(1.04)";
      document
        .querySelectorAll(".drop-target")
        .forEach((node) => node.classList.remove("drop-target"));
      targetAt(event)?.classList.add("drop-target");
    });
    const finish = (event: PointerEvent) => {
      clearTimeout(timer);
      if (!dragging) return;
      dragging = false;
      const over = targetAt(event);
      if (over) {
        const from = group.findIndex((entry) => entry.id === tile.id);
        const to = group.findIndex((entry) => entry.id === over.dataset.tile);
        const [moved] = group.splice(from, 1);
        if (moved) group.splice(to, 0, moved);
        saveOrder();
      }
      render();
    };
    button.addEventListener("pointerup", finish);
    button.addEventListener("pointercancel", finish);
    button.addEventListener("contextmenu", (event) => event.preventDefault());
  };

  // ─── History and search results ──────────────────────────────────────────────────────────
  // The history is hidden until a swipe up on the home page or until the search bar is focused.
  // It lists the site sections opened this visit, newest first. Typing shows matching sections.

  let historyRevealed = false;
  let searchFocused = false;

  const listCard = (tile: Tile) => {
    const button = element("button", {
      className: "arcessa-list-card",
      attributes: { type: "button", "data-tile": tile.id, "aria-label": tile.name },
      children: [
        element("span", {
          className: "arcessa-list-icon",
          html: appIcon(tile.icon, "app-icon"),
        }),
        element("span", { className: "arcessa-list-label", text: tile.name }),
      ],
    });
    button.addEventListener("click", () => open(tile.id));
    return button;
  };

  const renderHistory = () => {
    const query = search.value.trim().toLowerCase();
    const shown = query !== "" || historyRevealed || searchFocused;
    historyPanel.hidden = !shown;
    home.classList.toggle("history-shown", shown);
    if (!shown) return;
    if (query !== "") {
      const matches = allTiles.filter(
        (tile) =>
          tile.name.toLowerCase().includes(query) ||
          tile.id.includes(query) ||
          (findApp(tile.id)?.keywords ?? []).some((word) => word.includes(query)),
      );
      historyPanel.replaceChildren(
        matches.length
          ? element("div", {
              className: "arcessa-list",
              attributes: { role: "list", "aria-label": "Search results" },
              children: matches.map((tile) =>
              element("div", { attributes: { role: "listitem" }, children: [listCard(tile)] }),
              ),
            })
          : element("p", { className: "arcessa-history-empty", text: "No apps found." }),
      );
      return;
    }
    const items = recent.map(tileById).filter((tile): tile is Tile => tile !== undefined);
    historyPanel.replaceChildren(
      items.length
        ? element("div", {
            className: "arcessa-list",
            attributes: { role: "list", "aria-label": "Recently opened" },
            children: items.map((tile) =>
              element("div", { attributes: { role: "listitem" }, children: [listCard(tile)] }),
            ),
          })
        : element("p", {
            className: "arcessa-history-empty",
            text: "Nothing launched yet. Sections you open will show up here.",
          }),
    );
  };

  function hideHistory(): void {
    historyRevealed = false;
    searchFocused = false;
    if (search.value) search.value = "";
    if (document.activeElement === search) search.blur();
    renderHistory();
  }

  search.addEventListener("focus", () => {
    searchFocused = true;
    renderHistory();
  });
  search.addEventListener("blur", () => {
    setTimeout(() => {
      if (document.activeElement === search) return;
      if (historyPanel.contains(document.activeElement)) return;
      searchFocused = false;
      renderHistory();
    }, 0);
  });
  search.addEventListener("input", renderHistory);
  search.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      hideHistory();
      return;
    }
    if (event.key !== "Enter") return;
    const first = historyPanel.querySelector<HTMLElement>(".arcessa-list-card");
    if (first?.dataset.tile) open(first.dataset.tile);
  });

  // Swipe up on the home page reveals the history; swiping or tapping the history hides it.
  let swipeStart: { x: number; y: number } | null = null;
  home.addEventListener("pointerdown", (event) => {
    swipeStart = { x: event.clientX, y: event.clientY };
  });
  home.addEventListener("pointerup", (event) => {
    const start = swipeStart;
    swipeStart = null;
    if (!start) return;
    const dy = event.clientY - start.y;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) > Math.abs(dy) || Math.abs(dy) < 48) return;
    if (dy < 0 && historyPanel.hidden) {
      historyRevealed = true;
      renderHistory();
    } else if (dy > 0 && !historyPanel.hidden) {
      hideHistory();
    }
  });
  historyPanel.addEventListener("click", (event) => {
    if (event.target === historyPanel || (event.target as HTMLElement).closest(".arcessa-list"))
      if (event.target === historyPanel) hideHistory();
  });

  // ─── Long-press menu on empty home space ──────────────────────────────────────────────────
  // Wallpaper only: it opens the site's Wallpaper app with its wallpaper choices and recolor.

  let menu: HTMLElement | null = null;
  function closeMenu(): void {
    menu?.remove();
    menu = null;
  }

  const openMenu = (x: number, y: number) => {
    closeMenu();
    const item = element("button", {
      className: "arcessa-menu-item",
      attributes: { type: "button", role: "menuitem" },
      text: "Wallpaper",
    });
    item.addEventListener("click", () => open("wallpapers"));
    menu = element("div", {
      className: "arcessa-menu",
      attributes: { role: "menu", "aria-label": "Home" },
      children: [item],
    });
    phone.append(menu);
    const bounds = phone.getBoundingClientRect();
    const left = Math.min(Math.max(8, x - bounds.left), bounds.width - menu.offsetWidth - 8);
    const top = Math.min(Math.max(8, y - bounds.top), bounds.height - menu.offsetHeight - 8);
    menu.style.left = left + "px";
    menu.style.top = top + "px";
    item.focus({ preventScroll: true });
  };

  const isEmptySpace = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    !target.closest(
      ".arcessa-tile, .arcessa-favorite, .arcessa-dock, .arcessa-menu, .arcessa-list-card",
    ) &&
    (target === grid || target === home || target === historyPanel || grid.contains(target));

  let holdTimer = 0;
  let holdStart = { x: 0, y: 0 };
  home.addEventListener("pointerdown", (event) => {
    if (!isEmptySpace(event.target)) return;
    if (menu) closeMenu();
    holdStart = { x: event.clientX, y: event.clientY };
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => {
      navigator.vibrate?.(12);
      openMenu(holdStart.x, holdStart.y);
    }, 500);
  });
  home.addEventListener("pointermove", (event) => {
    if (Math.hypot(event.clientX - holdStart.x, event.clientY - holdStart.y) > 10)
      clearTimeout(holdTimer);
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"] as const) {
    home.addEventListener(type, () => clearTimeout(holdTimer));
  }
  home.addEventListener("contextmenu", (event) => {
    if (!isEmptySpace(event.target)) return;
    event.preventDefault();
    clearTimeout(holdTimer);
    openMenu(event.clientX, event.clientY);
  });
  phone.addEventListener("pointerdown", (event) => {
    if (menu && !(event.target as HTMLElement).closest(".arcessa-menu")) closeMenu();
  });
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeMenu();
    if (!historyPanel.hidden) hideHistory();
  });

  // ─── Drawer ───────────────────────────────────────────────────────────────────────────────

  drawerButton.addEventListener("click", () => {
    hideHistory();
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
  renderHistory();
  // Wallpaper changes recolor the palette, which can change adaptive fills and their labels.
  onPaletteChange(() => paintCardLabels());
  if (deepLink) open(deepLink);
}
