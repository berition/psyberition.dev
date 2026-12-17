import type { AppContext, AppInstance } from "../desktop/types";
import { element, wait } from "../shared/dom";

// ─── Plugin manager ──────────────────────────────────────────────────────────────────────────
// Modeled on demiArch's plugins.sh and plugins.manifest: no hyprpm, no AUR, no root. Each
// plugin is pinned to a commit, built as the user, and loaded at login only if its stamp
// matches the running Hyprland. Toggles here load and unload them live.

interface PluginRow {
  name: string;
  repository: string;
  commit: string;
  desktops: "both" | "standard";
  tested: string;
  description: string;
}

const plugins: PluginRow[] = [
  {
    name: "borders-plus-plus",
    repository: "hyprwm/hyprland-plugins",
    commit: "2e03a09a92ba8b0adcd2840a69d84ffc2174b886",
    desktops: "both",
    tested: "0.57.2",
    description: "an extra border around each window, with the plugin's own defaults",
  },
  {
    name: "hyprfocus",
    repository: "hyprwm/hyprland-plugins",
    commit: "2e03a09a92ba8b0adcd2840a69d84ffc2174b886",
    desktops: "both",
    tested: "0.57.2",
    description: "the window that gets the focus slides up a little (slide_height 5)",
  },
  {
    name: "hyprbars",
    repository: "hyprwm/hyprland-plugins",
    commit: "2e03a09a92ba8b0adcd2840a69d84ffc2174b886",
    desktops: "standard",
    tested: "0.57.2",
    description: "title bars with minimize, maximize and close; double-click to maximize",
  },
  {
    name: "dynamic-cursors",
    repository: "VirtCode/hypr-dynamic-cursors",
    commit: "2749c9d2c4377a3bb8d37bb3358c7f11fb77f2d2",
    desktops: "both",
    tested: "-",
    description: "the cursor stretches as it moves, and tilts over text",
  },
];

export function mountPlugins(container: HTMLElement, context: AppContext): AppInstance {
  const desktop = context.desktop;
  const log = element("pre", {
    className: "plugins-log",
    attributes: { "aria-live": "polite" },
  });
  const list = element("div", { className: "plugins-list" });
  const header = element("header", {
    className: "plugins-header",
    children: [
      element("h2", { text: "plugins.sh" }),
      element("p", {
        text:
          "PSY's Hyprland plugins, built by demiArch on this computer. No hyprpm, no root, " +
          "no password. Pinned in plugins.manifest, checked against Hyprland 0.57.2.",
      }),
    ],
  });

  const say = (text: string) => {
    log.textContent += `${text}\n`;
    log.scrollTop = log.scrollHeight;
  };

  const render = () => {
    const rows = plugins.map((plugin) => {
      const enabled = desktop.pluginEnabled(plugin.name);
      const onlyStandard = plugin.desktops === "standard" && desktop.mode() !== "standard";
      const toggle = element("button", {
        className: `plugin-toggle${enabled ? " on" : ""}`,
        attributes: {
          type: "button",
          role: "switch",
          "aria-checked": String(enabled),
          "aria-label": `${plugin.name} loaded`,
        },
      });
      toggle.addEventListener("click", async () => {
        const next = !desktop.pluginEnabled(plugin.name);
        if (next) {
          say(`$ hyprctl plugin load ~/.local/share/demiarch/plugins/${plugin.name}.so`);
          await wait(120);
          say("ok");
        } else {
          say(`$ hyprctl plugin unload ~/.local/share/demiarch/plugins/${plugin.name}.so`);
          say("ok");
        }
        desktop.setPluginEnabled(plugin.name, next);
      });
      return element("div", {
        className: "plugin-row",
        children: [
          element("div", {
            className: "plugin-text",
            children: [
              element("p", { className: "plugin-name", text: plugin.name }),
              element("p", { className: "plugin-description", text: plugin.description }),
              element("p", {
                className: "plugin-meta",
                text:
                  `${plugin.repository} @ ${plugin.commit.slice(0, 12)} \u00b7 ` +
                  `${plugin.desktops} \u00b7 tested ${plugin.tested}` +
                  (onlyStandard ? " \u00b7 shows on the standard desktop" : ""),
              }),
            ],
          }),
          toggle,
        ],
      });
    });
    const wobbleEnabled = desktop.wobbleEnabled();
    const wobbleToggle = element("button", {
      className: `plugin-toggle${wobbleEnabled ? " on" : ""}`,
      attributes: {
        type: "button",
        role: "switch",
        "aria-checked": String(wobbleEnabled),
        "aria-label": "Wobbly windows",
      },
    });
    wobbleToggle.addEventListener("click", () =>
      desktop.setWobbleEnabled(!desktop.wobbleEnabled()),
    );
    rows.push(
      element("div", {
        className: "plugin-row builtin",
        children: [
          element("div", {
            className: "plugin-text",
            children: [
              element("p", { className: "plugin-name", text: "decoration:wobble (built in)" }),
              element("p", {
                className: "plugin-description",
                text:
                  "not a plugin: Hyprland 0.57's own wobbly windows. Floating windows only.",
              }),
              element("p", {
                className: "plugin-meta",
                text: "intensity 0.8 \u00b7 stiffness 300 \u00b7 damping 30 \u00b7 mesh 20",
              }),
            ],
          }),
          wobbleToggle,
        ],
      }),
    );
    list.replaceChildren(...rows);
  };

  const buildButton = element("button", {
    className: "button",
    text: "plugins.sh build",
    attributes: { type: "button" },
  });
  buildButton.addEventListener("click", async () => {
    buildButton.disabled = true;
    say(`$ ~/.config/hypr/plugins.sh build ${desktop.mode()}`);
    for (const plugin of plugins) {
      if (plugin.desktops === "standard" && desktop.mode() !== "standard") {
        say(`skip  ${plugin.name} (standard desktop only)`);
        continue;
      }
      say(`fetch ${plugin.repository} ${plugin.commit.slice(0, 12)}`);
      await wait(180);
      say(`make  ${plugin.name} ... ok`);
      await wait(220);
      say(`stamp ${plugin.name}.stamp = hyprland 0.57.2`);
    }
    say("done. plugins load at the next login (or now: toggle them above).");
    buildButton.disabled = false;
  });

  const unsubscribe = desktop.onPluginsChange(render);
  render();
  container.append(
    element("div", {
      className: "plugins-app",
      children: [
        header,
        list,
        element("div", { className: "plugins-actions", children: [buildButton] }),
        log,
      ],
    }),
  );
  return { destroy: unsubscribe };
}
