import { findApp, apps } from "../apps/registry";
import { runBootLog } from "../boot/bootlog";
import { runLimine } from "../boot/limine";
import { runLy } from "../boot/ly";
import { appIcon } from "../shared/brand";
import { element, wait } from "../shared/dom";
import { cssCurves, reducedMotion } from "../shared/motion";
import { preferences, updatePreferences, type DesktopMode } from "../shared/preferences";
import { applyViewHintPreference, createViewHint } from "../shared/view-hint";
import {
  activeWallpaper,
  nextWallpaper,
  onWallpaperChange,
  restoreWallpaper,
} from "../theme/wallpapers";
import { Compositor } from "./compositor";
import { DynamicCursor } from "./cursor";
import { Keybinds, type KeybindAction } from "./keybinds";
import { Notifications } from "./notifications";
import { Rofi, type RofiEntry } from "./rofi";
import { services } from "./services";
import type { DesktopApi, Direction, OpenOptions } from "./types";
import { Waybar } from "./waybar";
import "../styles/desktop.css";

// ─── Session ─────────────────────────────────────────────────────────────────────────────────
// Limine, the boot log and ly on the first visit; ly alone afterwards; then the desktop.
// Logging out keeps the desktop in memory and returns to ly.

const pluginNames = ["borders-plus-plus", "hyprfocus", "hyprbars", "dynamic-cursors"];

class Desktop {
  readonly root: HTMLElement;
  readonly compositor: Compositor;
  readonly notifications: Notifications;
  readonly rofi: Rofi;
  readonly keybinds: Keybinds;
  readonly cursor: DynamicCursor;
  readonly api: DesktopApi;
  private readonly wallpaperLayers: HTMLElement[];
  private readonly pluginListeners = new Set<() => void>();
  private started = false;

  constructor(
    host: HTMLElement,
    mode: DesktopMode,
    private readonly hooks: {
      logout(): void;
      reboot(): void;
      shutdown(): void;
    },
  ) {
    const wallpaperFront = element("div", { className: "wallpaper-layer" });
    const wallpaperBack = element("div", { className: "wallpaper-layer" });
    this.wallpaperLayers = [wallpaperFront, wallpaperBack];
    const windows = element("div", { className: "window-layer" });
    const viewHint = createViewHint("desktop");
    const bars = element("div", { className: "bar-layer" });
    const overlays = element("div", { className: "overlay-layer" });
    const skip = element("a", {
      className: "skip-link",
      text: "Skip the desktop and read the plain page",
      attributes: { href: "/?plain" },
    });
    this.root = element("div", {
      className: "desktop",
      attributes: {
        role: "application",
        "aria-roledescription": "demiArch desktop",
        "aria-label": "PSYberition's demiArch desktop",
      },
      children: [skip, wallpaperBack, wallpaperFront, viewHint, windows, bars, overlays],
    });
    this.root.hidden = true;
    host.append(this.root);
    applyViewHintPreference();

    this.compositor = new Compositor(windows, mode);
    this.notifications = new Notifications(overlays);
    this.rofi = new Rofi(overlays);
    this.api = this.createApi();
    this.compositor.api = this.api;
    this.compositor.pluginEnabled = (name) => this.pluginEnabled(name);
    this.compositor.wobbleEnabled = () => preferences().wobble;
    const waybar = new Waybar(bars, this.compositor, {
      openLauncher: () => this.openLauncher(),
      openPowerMenu: () => this.openPowerMenu(),
      toggleNotifications: () => this.notifications.toggleCenter(),
      toggleMode: () =>
        this.setMode(this.compositor.mode() === "tiling" ? "standard" : "tiling"),
      openApp: (id) => this.api.openApp(id),
      notificationCount: () => this.notifications.count(),
    });
    this.notifications.onChange(() => waybar.render());
    this.cursor = new DynamicCursor(this.root, () =>
      document.body.classList.contains("window-dragging") ? "move" : null,
    );
    this.keybinds = new Keybinds(this.keybindActions());
    this.keybinds.enabled = false;
    services.keybinds = this.keybinds;

    this.root.addEventListener("pointermove", (event) => {
      const zone = (event.target as HTMLElement).closest<HTMLElement>(".resize-zone");
      if (!zone) return;
      const windowElement = zone.closest<HTMLElement>(".window");
      const managed = this.compositor.windows.get(Number(windowElement?.dataset.window));
      if (managed)
        zone.dataset.cursor = Compositor.edgeCursor(managed, event.clientX, event.clientY);
    });
    addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.notifications.centerOpen) {
        this.notifications.toggleCenter(false);
      }
    });

    this.applyMode(mode);
    this.applyPlugins();
    this.paintWallpaper(activeWallpaper().url, false);
    onWallpaperChange((wallpaper) => this.paintWallpaper(wallpaper.url, true));
  }

  // ─── API for apps ──────────────────────────────────────────────────────────────────────────

  private createApi(): DesktopApi {
    return {
      openApp: (appId, options) => this.openApp(appId, options),
      notify: (request) => {
        this.notifications.notify(request);
      },
      mode: () => this.compositor.mode(),
      setMode: (mode) => this.setMode(mode),
      logout: () => this.hooks.logout(),
      reboot: () => this.hooks.reboot(),
      shutdown: () => this.hooks.shutdown(),
      openLauncher: () => this.openLauncher(),
      showCheatSheet: () => this.openApp("keys"),
      listWindows: () =>
        [...this.compositor.windows.values()]
          .filter((window) => !window.closing)
          .map((window) => ({
            id: window.id,
            appId: window.app.id,
            title: window.title,
            workspace: window.workspace,
            floating: window.floating,
            rect: this.compositor.currentRect(window),
          })),
      switchWorkspace: (workspace) => this.compositor.switchWorkspace(workspace),
      pluginEnabled: (name) => this.pluginEnabled(name),
      setPluginEnabled: (name, enabled) => {
        updatePreferences({ plugins: { ...preferences().plugins, [name]: enabled } });
        this.applyPlugins();
      },
      wobbleEnabled: () => preferences().wobble,
      setWobbleEnabled: (enabled) => {
        updatePreferences({ wobble: enabled });
        this.applyPlugins();
      },
      onPluginsChange: (listener) => {
        this.pluginListeners.add(listener);
        return () => this.pluginListeners.delete(listener);
      },
    };
  }

  pluginEnabled(name: string): boolean {
    return preferences().plugins[name] !== false;
  }

  private applyPlugins(): void {
    for (const name of pluginNames) {
      this.root.classList.toggle(`plugin-${name}`, this.pluginEnabled(name));
    }
    this.cursor?.setPluginEnabled(this.pluginEnabled("dynamic-cursors"));
    for (const listener of this.pluginListeners) listener();
  }

  private applyMode(mode: DesktopMode): void {
    this.root.dataset.mode = mode;
    document.body.dataset.mode = mode;
  }

  setMode(mode: DesktopMode): void {
    if (mode === this.compositor.mode()) return;
    updatePreferences({ mode });
    this.applyMode(mode);
    this.compositor.setMode(mode);
    this.applyPlugins();
    this.notifications.notify({
      appName: "demiArch",
      summary: mode === "tiling" ? "Tiling desktop" : "Standard desktop",
      body:
        mode === "tiling"
          ? "Centered master layout, keyboard first. Alt+E floats a window, " +
          "and floating windows wobble."
          : "Floating windows with hyprbars title bars and a taskbar. " +
          "Drag a title bar to wobble it.",
      icon: "demiarch",
      timeout: 4500,
    });
  }

  openApp(appId: string, options: OpenOptions = {}): void {
    if (appId.startsWith("terminal:")) {
      this.openApp("terminal", { ...options, argument: appId.slice("terminal:".length) });
      return;
    }
    if (appId === "contact") {
      this.showContact();
      return;
    }
    const app = findApp(appId);
    if (!app) return;
    const floatByDefault = appId === "keys" && this.compositor.mode() === "tiling";
    this.compositor.open(app, floatByDefault ? { floating: true, ...options } : options);
    if (app.path && app.path !== "/") history.replaceState(null, "", app.path);
  }

  showContact(): void {
    this.notifications.notify({
      appName: "PSYberition",
      summary: "Get in touch",
      body:
        "Questions, feedback or collaboration: open an issue on the relevant repository, " +
        "or email me.",
      icon: "contact",
      timeout: 0,
      actions: [
        { label: "GitHub", href: "https://github.com/PSYberition" },
        { label: "dev@berition.com", href: "mailto:dev@berition.com" },
      ],
    });
  }

  // ─── Launcher and power menu ───────────────────────────────────────────────────────────────

  openLauncher(): void {
    const entries: RofiEntry[] = apps
      .filter((app) => !app.hidden)
      .map((app) => ({
        id: app.id,
        name: app.name,
        detail: app.description,
        icon: appIcon(app.icon, "app-icon"),
        keywords: app.keywords,
        run: () => this.openApp(app.id),
      }));
    entries.splice(5, 0, {
      id: "contact",
      name: "Contact",
      detail: "GitHub and email",
      icon: appIcon("contact", "app-icon"),
      keywords: ["contact", "email", "github", "hire"],
      run: () => this.showContact(),
    });
    this.rofi.open(entries, "Search for a program", "Apps");
  }

  openPowerMenu(): void {
    const entry = (id: string, name: string, glyph: string, run: () => void): RofiEntry => ({
      id,
      name,
      run,
      icon: `<span class="rofi-glyph">${glyph}</span>`,
    });
    this.rofi.open(
      [
        entry("lock", "Lock", "\uf023", () => this.hooks.logout()),
        entry("logout", "Log out", "\u{f0219}", () => this.hooks.logout()),
        entry("restart", "Restart", "\uf021", () => this.hooks.reboot()),
        entry("shutdown", "Shut down (plain page)", "\u23fb", () => this.hooks.shutdown()),
      ],
      "Power",
      "Power menu",
    );
  }

  // ─── Keys ──────────────────────────────────────────────────────────────────────────────────

  private keybindActions(): KeybindAction[] {
    const compositor = this.compositor;
    const focused = () => compositor.focusedId();
    const actions: KeybindAction[] = [
      {
        id: "terminal",
        label: "Open a terminal",
        group: "Apps",
        defaultCombo: "Alt+Enter",
        run: () => this.openApp("terminal"),
      },
      {
        id: "launcher",
        label: "Open the app launcher",
        group: "Apps",
        defaultCombo: "Alt+D",
        run: () => (this.rofi.isOpen ? this.rofi.close() : this.openLauncher()),
      },
      {
        id: "launcher-alternate",
        label: "Open the app launcher (second key)",
        group: "Apps",
        defaultCombo: "Alt+R",
        run: () => this.openLauncher(),
      },
      {
        id: "keys",
        label: "Show all keys",
        group: "Apps",
        defaultCombo: "Alt+/",
        run: () => this.openApp("keys"),
      },
      {
        id: "close",
        label: "Close the window",
        group: "Windows",
        defaultCombo: "Alt+Q",
        run: () => {
          const id = focused();
          if (id !== null) compositor.close(id);
        },
      },
      {
        id: "float",
        label: "Float or tile the window",
        group: "Windows",
        defaultCombo: "Alt+E",
        run: () => compositor.toggleFloating(),
      },
      {
        id: "fullscreen",
        label: "Fullscreen",
        group: "Windows",
        defaultCombo: "Alt+F",
        run: () => compositor.toggleFullscreen(),
      },
      {
        id: "master-grow",
        label: "Widen the master",
        group: "Windows",
        defaultCombo: "Alt+]",
        run: () => compositor.adjustMasterFactor(0.05),
      },
      {
        id: "master-shrink",
        label: "Narrow the master",
        group: "Windows",
        defaultCombo: "Alt+[",
        run: () => compositor.adjustMasterFactor(-0.05),
      },
    ];
    const directions: [Direction, string, string][] = [
      ["left", "H", "Left"],
      ["down", "J", "Down"],
      ["up", "K", "Up"],
      ["right", "L", "Right"],
    ];
    for (const [direction, letter, arrow] of directions) {
      actions.push({
        id: `focus-${direction}`,
        label: `Focus ${direction}`,
        group: "Focus",
        defaultCombo: `Alt+${letter}`,
        run: () => compositor.focusDirection(direction),
      });
      actions.push({
        id: `focus-${direction}-arrow`,
        label: `Focus ${direction} (arrow)`,
        group: "Focus",
        defaultCombo: `Alt+${arrow}`,
        run: () => compositor.focusDirection(direction),
      });
      actions.push({
        id: `swap-${direction}`,
        label: `Swap ${direction}`,
        group: "Focus",
        defaultCombo: `Alt+Shift+${letter}`,
        run: () => compositor.swapDirection(direction),
      });
    }
    for (let workspace = 1; workspace <= 5; workspace += 1) {
      actions.push({
        id: `workspace-${workspace}`,
        label: `Go to workspace ${workspace}`,
        group: "Workspaces",
        defaultCombo: `Alt+Shift+${workspace}`,
        run: () => compositor.switchWorkspace(workspace),
      });
      actions.push({
        id: `move-${workspace}`,
        label: `Move window to workspace ${workspace}`,
        group: "Workspaces",
        defaultCombo: `Alt+Ctrl+${workspace}`,
        run: () => {
          const id = focused();
          if (id !== null) compositor.moveToWorkspace(id, workspace);
        },
      });
    }
    actions.push(
      {
        id: "mode",
        label: "Switch tiling and standard",
        group: "Desktop",
        defaultCombo: "Alt+M",
        run: () => this.setMode(compositor.mode() === "tiling" ? "standard" : "tiling"),
      },
      {
        id: "wallpaper",
        label: "Next wallpaper (recolors)",
        group: "Desktop",
        defaultCombo: "Alt+B",
        run: () => void nextWallpaper(),
      },
      {
        id: "bar",
        label: "Hide or show the bar",
        group: "Desktop",
        defaultCombo: "Alt+Shift+B",
        run: () => compositor.setBarHidden(!compositor.barHidden),
      },
      {
        id: "notifications",
        label: "Notification center",
        group: "Desktop",
        defaultCombo: "Alt+N",
        run: () => this.notifications.toggleCenter(),
      },
      {
        id: "logout",
        label: "Log out (back to ly)",
        group: "Desktop",
        defaultCombo: "Alt+Shift+E",
        run: () => this.hooks.logout(),
      },
    );
    return actions;
  }

  // ─── Wallpaper ─────────────────────────────────────────────────────────────────────────────

  private paintWallpaper(url: string, animate: boolean): void {
    const [front, back] = this.wallpaperLayers;
    if (!front || !back) return;
    back.style.backgroundImage = front.style.backgroundImage;
    front.style.backgroundImage = `url("${url}")`;
    if (animate && !reducedMotion()) {
      front.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 600,
        easing: cssCurves.easeOutQuint,
      });
    }
  }

  // ─── Showing and hiding ────────────────────────────────────────────────────────────────────

  async show(mode: DesktopMode, deepLink: string): Promise<void> {
    this.root.hidden = false;
    document.body.classList.add("desktop-active");
    this.keybinds.enabled = true;
    if (mode !== this.compositor.mode()) {
      updatePreferences({ mode });
      this.applyMode(mode);
      this.compositor.setMode(mode);
    }
    if (!reducedMotion()) {
      await this.root
        .animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 300,
          easing: cssCurves.easeOutQuint,
        })
        .finished.catch(() => undefined);
    }
    if (this.started && this.compositor.windows.size > 0) return;
    this.started = true;
    if (deepLink && findApp(deepLink)) {
      this.openApp(deepLink);
    } else {
      this.openApp("terminal", { argument: "demiarch-fetch" });
      await wait(reducedMotion() ? 0 : 140);
      this.openApp("about");
    }
    setTimeout(
      () => {
        this.notifications.notify({
          appName: "demiArch",
          summary: "Welcome to demiArch",
          body: "Alt+D opens apps. Alt+Shift+B hides the bar. Alt+/ shows the keys.",
          icon: "demiarch",
          timeout: 6500,
        });
      },
      reducedMotion() ? 0 : 900,
    );
  }

  hide(): void {
    this.rofi.close(true);
    this.notifications.toggleCenter(false);
    this.keybinds.enabled = false;
    this.root.hidden = true;
    document.body.classList.remove("desktop-active");
  }
}

// ─── Plain page ──────────────────────────────────────────────────────────────────────────────

function showPlainPage(host: HTMLElement): void {
  host.hidden = true;
  document.body.classList.remove("os-active", "desktop-active");
  const staticPage = document.getElementById("static-page");
  if (staticPage) staticPage.inert = false;
  history.replaceState(null, "", "/?plain");
  if (!document.querySelector(".boot-again")) {
    const again = element("a", {
      className: "boot-again",
      text: "Boot demiArch",
      attributes: { href: "/" },
    });
    document.body.append(again);
  }
}

// ─── Entry ───────────────────────────────────────────────────────────────────────────────────

export async function startSession(host: HTMLElement, deepLink: string): Promise<void> {
  host.hidden = false;
  document.body.classList.add("os-active");
  const staticPage = document.getElementById("static-page");
  if (staticPage) staticPage.inert = true;
  const stage = element("div", { className: "boot-stage" });
  host.append(stage);
  void restoreWallpaper();

  let desktop: Desktop | null = null;
  let next: "boot" | "login" | "desktop" =
    deepLink || preferences().skipToDesktop
      ? "desktop"
      : !preferences().hasBooted && !reducedMotion()
        ? "boot"
        : "login";
  let mode = preferences().mode;

  type Outcome = "login" | "boot" | "plain";
  let resolveOutcome: (outcome: Outcome) => void = () => undefined;
  const createDesktop = () =>
    new Desktop(host, mode, {
      logout: () => resolveOutcome("login"),
      reboot: () => resolveOutcome("boot"),
      shutdown: () => resolveOutcome("plain"),
    });

  for (;;) {
    if (next === "boot") {
      await runLimine(stage);
      await runBootLog(stage);
      updatePreferences({ hasBooted: true });
      next = "login";
    }
    if (next === "login") {
      updatePreferences({ hasBooted: true });
      const result = await runLy(stage, mode);
      if (result.action === "shutdown") {
        showPlainPage(host);
        return;
      }
      if (result.action === "reboot") {
        next = "boot";
        continue;
      }
      mode = result.mode;
    }
    desktop ??= createDesktop();
    const outcome = await new Promise<Outcome>((resolve) => {
      resolveOutcome = resolve;
      void desktop?.show(mode, deepLink);
    });
    desktop.hide();
    deepLink = "";
    if (outcome === "plain") {
      showPlainPage(host);
      return;
    }
    next = outcome;
  }
}
