import { waybarClockText } from "../boot/bigclock";
import { demiarchMark } from "../shared/brand";
import { element } from "../shared/dom";
import type { Compositor } from "./compositor";

// ─── Waybar ──────────────────────────────────────────────────────────────────────────────────
// The bars follow demiArch's current Waybar (staging core/desktops/shared/waybar), in both modes:
//   top left      the dA settings button, then the focused window's title
//   top center    time and date
//   top right     power menu
//   bottom left   app menu (the dA Apps button that opens rofi)
//   bottom center workspaces 1 to 5, each its own outer pill holding its open windows as cards,
//                 or its number card when it is empty; the active one pops up 4px
//   bottom right  mode button and status, as separate gradient cards
// The outer pills sit flush against the screen edges, with square corners where they touch an
// edge. Glyphs are Maple Mono NF's Nerd Font icons, as in demiArch's config.jsonc.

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
  gear: "\uf013",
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
      // demiArch's bottom right order: tray, mode, updates, volume, network, bluetooth,
      // notifications. The site has no tray icons, and Waybar hides an empty tray, so the tray
      // is left out and the mode button is the first card.
      const mode = moduleButton("waybar-mode", glyph.tiling, "Switch desktop");
      mode.addEventListener("click", () => this.actions.toggleMode());
      this.modeButtons.push(mode);
      const updates = moduleButton(
        "waybar-updates",
        glyph.updates + " 0",
        "demiarch update: nothing waiting",
      );
      updates.addEventListener("click", () => this.actions.openApp("terminal:demiarch update"));
      const bell = moduleButton("waybar-notifications", glyph.bell, "Notifications");
      bell.addEventListener("click", () => this.actions.toggleNotifications());
      this.bells.push(bell);
      return [
        mode,
        updates,
        element("span", { className: "waybar-module waybar-volume", text: glyph.volume + " 64%" }),
        element("span", { className: "waybar-module waybar-network", text: glyph.wired + " Wired" }),
        element("span", {
          className: "waybar-module waybar-bluetooth",
          text: glyph.bluetooth + " On",
        }),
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
    const settings = moduleButton("waybar-settings", glyph.gear + "  dA", "demiArch settings");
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
        // Bottom center (#84): the group is transparent, and each workspace is its own pill.
        panel("desktops", [this.workspaces]),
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

    // Each workspace is its own outer pill: its number card (only while it is empty, #88) and
    // one card per open window of that workspace (#84).
    const windows = [...compositor.windows.values()].filter((window) => !window.closing);
    const focused = compositor.focusedWindow();
    const buttons: HTMLElement[] = [];
    for (let workspace = 1; workspace <= 5; workspace += 1) {
      const active = workspace === compositor.activeWorkspace;
      const pill = element("div", {
        className: "waybar-workspace",
        attributes: { role: "group", "aria-label": "Workspace " + workspace },
      });
      const label = element("button", {
        className: "waybar-workspace-label",
        text: String(workspace),
        attributes: {
          type: "button",
          "aria-label": "Workspace " + workspace,
          "aria-current": String(active),
        },
      });
      label.addEventListener("click", () => compositor.switchWorkspace(workspace));
      pill.append(label);
      const open = windows.filter((window) => window.workspace === workspace);
      pill.classList.toggle("active", active);
      pill.classList.toggle("empty", open.length === 0);
      for (const window of open) {
        const task = element("button", {
          className: "waybar-task",
          attributes: { type: "button", title: window.title, "aria-label": window.title },
        });
        task.innerHTML = compositor.iconFor(window);
        task.append(element("span", { text: window.title.slice(0, 24) }));
        task.classList.toggle("active", focused?.id === window.id && !window.minimized);
        task.classList.toggle("minimized", window.minimized);
        task.addEventListener("click", () => {
          if (focused?.id === window.id && !window.minimized && active) {
            compositor.minimize(window.id);
          } else {
            compositor.focus(window.id, "click");
          }
        });
        task.addEventListener("auxclick", (event) => {
          if (event.button === 1) compositor.close(window.id);
        });
        pill.append(task);
      }
      buttons.push(pill);
    }
    this.workspaces.replaceChildren(...buttons);
    const title = focused?.title ?? "";
    this.windowTitle.textContent = title.length > 60 ? title.slice(0, 59) + "\u2026" : title;
  }
}
