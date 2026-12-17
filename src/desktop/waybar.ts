import { waybarClockText } from "../boot/bigclock";
import { demiarchMark } from "../shared/brand";
import { element } from "../shared/dom";
import type { Compositor } from "./compositor";

// ─── Waybar ──────────────────────────────────────────────────────────────────────────────────
// Six separate floating panels, each sized to its contents, in both modes:
//   top left      the focused window's name
//   top center    time and date
//   top right     power menu
//   bottom left   app menu (the dA Apps button that opens rofi)
//   bottom center desktops (workspaces 1 to 5) and the taskbar
//   bottom right  system tray and status
// The pill style is demiArch's standard-desktop waybar: surface at 0.88, 2px primary border at
// 0.35, radius 10. Glyphs are Maple Mono NF's Nerd Font icons, as in waybar.jsonc.

export interface WaybarActions {
  openLauncher(): void;
  openPowerMenu(): void;
  toggleNotifications(): void;
  toggleMode(): void;
  openApp(appId: string): void;
  notificationCount(): number;
}

const glyph = {
  volume: "\uf028",
  wired: "\u{f0200}",
  bluetooth: "\uf293",
  bell: "\u{f009a}",
  bellEmpty: "\u{f009c}",
  power: "\u23fb",
  updates: "\uf021",
  tiling: "\uf00a",
  floating: "\uf2d0",
  palette: "\uf1de",
  arch: "\uf303",
};

function moduleButton(className: string, text: string, label: string): HTMLButtonElement {
  return element("button", {
    className: `waybar-module ${className}`,
    text,
    attributes: { type: "button", "aria-label": label, title: label },
  });
}

export class Waybar {
  private readonly topRow: HTMLElement;
  private readonly bottomRow: HTMLElement;
  private readonly workspaces: HTMLElement;
  private readonly windowTitle: HTMLElement;
  private readonly clocks: HTMLElement[] = [];
  private readonly taskbar: HTMLElement;
  private readonly bells: HTMLButtonElement[] = [];
  private readonly modeButtons: HTMLButtonElement[] = [];

  constructor(
    private readonly container: HTMLElement,
    private readonly compositor: Compositor,
    private readonly actions: WaybarActions,
  ) {
    this.workspaces = element("div", {
      className: "waybar-workspaces",
      attributes: { role: "group", "aria-label": "Workspaces" },
    });
    this.windowTitle = element("div", {
      className: "waybar-window",
      attributes: { "aria-live": "off" },
    });
    this.taskbar = element("div", {
      className: "waybar-taskbar",
      attributes: { role: "group", "aria-label": "Open windows" },
    });

    const launcher = (className: string) => {
      const button = moduleButton(className, "", "All your programs (Alt+D)");
      button.innerHTML = demiarchMark("waybar-mark");
      button.addEventListener("click", () => this.actions.openLauncher());
      return button;
    };
    const clock = () => {
      const time = element("time", { className: "waybar-module waybar-clock" });
      this.clocks.push(time);
      return time;
    };
    const status = () => {
      const bell = moduleButton("waybar-notifications", glyph.bell, "Notifications");
      bell.addEventListener("click", () => this.actions.toggleNotifications());
      this.bells.push(bell);
      const mode = moduleButton("waybar-tray-item", glyph.tiling, "Switch desktop");
      mode.addEventListener("click", () => this.actions.toggleMode());
      this.modeButtons.push(mode);
      const updates = moduleButton(
        "waybar-updates",
        `${glyph.updates} 0`,
        "demiarch update: nothing waiting",
      );
      updates.addEventListener("click", () => this.actions.openApp("terminal:demiarch update"));
      return [
        element("div", { className: "waybar-tray", children: [mode] }),
        updates,
        element("span", { className: "waybar-module", text: `${glyph.volume} 64%` }),
        element("span", { className: "waybar-module", text: `${glyph.wired} Wired` }),
        element("span", { className: "waybar-module", text: `${glyph.bluetooth} On` }),
        bell,
      ];
    };
    const power = () => {
      const button = moduleButton(
        "waybar-power",
        glyph.power,
        "Lock, log out, restart or shut down",
      );
      button.addEventListener("click", () => this.actions.openPowerMenu());
      return button;
    };

    // Settings (the sliders icon that used to sit in the tray) lives in the top-left panel,
    // so that panel always shows something, even when no window is focused.
    const settings = moduleButton("waybar-settings", glyph.palette, "Settings");
    settings.addEventListener("click", () => this.actions.openApp("settings"));

    const panel = (name: string, children: (HTMLElement | null)[]) =>
      element("div", { className: `waybar-group waybar-panel panel-${name}`, children });
    this.topRow = element("nav", {
      className: "waybar waybar-top",
      attributes: { "aria-label": "Top panels" },
      children: [
        panel("window", [settings, this.windowTitle]),
        panel("clock", [clock()]),
        panel("power", [power()]),
      ],
    });
    this.bottomRow = element("nav", {
      className: "waybar waybar-bottom",
      attributes: { "aria-label": "Bottom panels" },
      children: [
        panel("apps", [launcher("waybar-start")]),
        panel("desktops", [this.workspaces, this.taskbar]),
        panel("tray", status()),
      ],
    });
    container.append(this.topRow, this.bottomRow);
    compositor.onChange(() => this.render());
    this.render();
    this.tick();
    setInterval(() => this.tick(), 1000);
  }

  private tick(): void {
    const text = waybarClockText(new Date());
    for (const clock of this.clocks) {
      if (clock.textContent !== text) clock.textContent = text;
    }
  }

  render(): void {
    const compositor = this.compositor;
    const mode = compositor.mode();
    this.container.dataset.mode = mode;
    this.container.classList.toggle("bar-hidden", compositor.barHidden);
    for (const button of this.modeButtons) {
      button.textContent = mode === "tiling" ? glyph.tiling : glyph.floating;
      const label = `Desktop: ${mode}. Switch to ${mode === "tiling" ? "standard" : "tiling"}`;
      button.setAttribute("aria-label", label);
      button.title = label;
    }
    const count = this.actions.notificationCount();
    for (const bell of this.bells) {
      bell.textContent = count > 0 ? glyph.bell : glyph.bellEmpty;
      bell.classList.toggle("has-notifications", count > 0);
    }

    const buttons: HTMLElement[] = [];
    for (let workspace = 1; workspace <= 5; workspace += 1) {
      const button = element("button", {
        className: "waybar-workspace",
        text: String(workspace),
        attributes: {
          type: "button",
          "aria-label": `Workspace ${workspace}`,
          "aria-current": String(workspace === compositor.activeWorkspace),
        },
      });
      button.classList.toggle("active", workspace === compositor.activeWorkspace);
      button.classList.toggle("empty", !compositor.workspaceHasWindows(workspace));
      button.addEventListener("click", () => compositor.switchWorkspace(workspace));
      buttons.push(button);
    }
    this.workspaces.replaceChildren(...buttons);
    const focused = compositor.focusedWindow();
    const title = focused?.title ?? "";
    this.windowTitle.textContent = title.length > 60 ? `${title.slice(0, 59)}\u2026` : title;

    const tasks = [...compositor.windows.values()]
      .filter((window) => !window.closing && window.workspace === compositor.activeWorkspace)
      .map((window) => {
        const task = element("button", {
          className: "waybar-task",
          attributes: { type: "button", title: window.title, "aria-label": window.title },
        });
        task.innerHTML = compositor.iconFor(window);
        task.append(element("span", { text: window.title.slice(0, 24) }));
        task.classList.toggle("active", focused?.id === window.id && !window.minimized);
        task.classList.toggle("minimized", window.minimized);
        task.addEventListener("click", () => {
          if (focused?.id === window.id && !window.minimized) compositor.minimize(window.id);
          else compositor.focus(window.id, "click");
        });
        task.addEventListener("auxclick", (event) => {
          if (event.button === 1) compositor.close(window.id);
        });
        return task;
      });
    this.taskbar.replaceChildren(...tasks);
    this.taskbar.classList.toggle("empty", tasks.length === 0);
  }
}
