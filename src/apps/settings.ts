import { isReserved } from "../desktop/keybinds";
import { services } from "../desktop/services";
import type { AppContext, AppInstance } from "../desktop/types";
import { element } from "../shared/dom";
import { preferences, updatePreferences, type MotionPreference } from "../shared/preferences";
import { applyViewHintPreference } from "../shared/view-hint";

// ─── Settings ────────────────────────────────────────────────────────────────────────────────

function section(title: string, ...children: HTMLElement[]): HTMLElement {
  return element("section", {
    className: "settings-section",
    children: [element("h3", { text: title }), ...children],
  });
}

function choiceGroup<Value extends string>(
  name: string,
  label: string,
  options: [Value, string][],
  current: Value,
  onChange: (value: Value) => void,
): HTMLElement {
  const group = element("div", {
    className: "settings-choices",
    attributes: { role: "radiogroup", "aria-label": label },
  });
  for (const [value, text] of options) {
    const input = element("input", { attributes: { type: "radio", name, value } });
    input.checked = value === current;
    input.addEventListener("change", () => onChange(value));
    group.append(element("label", { className: "settings-choice", children: [input, text] }));
  }
  return group;
}

export function mountSettings(container: HTMLElement, context: AppContext): AppInstance {
  const desktop = context.desktop;
  const root = element("div", { className: "settings-app" });
  const keybindTable = element("div", { className: "keybind-table" });

  const renderKeybinds = () => {
    const keybinds = services.keybinds;
    if (!keybinds) return;
    keybindTable.replaceChildren(
      ...keybinds.list().map((action) => {
        const button = element("button", {
          className: "keybind-combo",
          text: action.combo || "unbound",
          attributes: {
            type: "button",
            "aria-label":
              `${action.label}: ${action.combo || "unbound"}.` + " Press to change.",
          },
        });
        button.addEventListener("click", () => {
          button.textContent = "press keys\u2026 (Esc cancels)";
          button.classList.add("capturing");
          keybinds.capture((combo) => {
            button.classList.remove("capturing");
            if (isReserved(combo)) {
              button.textContent = `${combo} belongs to the browser or OS`;
              setTimeout(renderKeybinds, 1400);
              return;
            }
            keybinds.rebind(action.id, combo);
          });
        });
        return element("div", {
          className: "keybind-row",
          children: [
            element("span", { className: "keybind-label", text: action.label }),
            button,
          ],
        });
      }),
    );
  };
  services.keybinds?.onChange(renderKeybinds);
  renderKeybinds();

  const resetButton = element("button", {
    className: "button",
    text: "Reset all keys",
    attributes: { type: "button" },
  });
  resetButton.addEventListener("click", () => services.keybinds?.resetAll());

  const skipBoot = element("input", { attributes: { type: "checkbox" } });
  skipBoot.checked = preferences().skipToDesktop;
  skipBoot.addEventListener("change", () =>
    updatePreferences({ skipToDesktop: skipBoot.checked }),
  );

  const showViewHint = element("input", { attributes: { type: "checkbox" } });
  showViewHint.checked = preferences().showViewHint;
  showViewHint.addEventListener("change", () => {
    updatePreferences({ showViewHint: showViewHint.checked });
    applyViewHintPreference();
  });

  const replay = element("button", {
    className: "button",
    text: "Restart (replay the boot)",
    attributes: { type: "button" },
  });
  replay.addEventListener("click", () => desktop.reboot());

  root.append(
    element("h2", { text: "Settings" }),
    section(
      "Desktop",
      choiceGroup(
        "mode",
        "Desktop layout",
        [
          ["tiling", "Tiling (Hyprland master layout)"],
          ["standard", "Standard (floating windows, title bars, taskbar)"],
        ],
        desktop.mode(),
        (mode) => desktop.setMode(mode),
      ),
    ),
    section(
      "Motion",
      choiceGroup<MotionPreference>(
        "motion",
        "Animations",
        [
          ["system", "Follow my system"],
          ["full", "All animations"],
          ["reduce", "Reduce motion"],
        ],
        preferences().motion,
        (motion) => updatePreferences({ motion }),
      ),
      element("label", {
        className: "settings-check",
        children: [skipBoot, "Skip the boot and login screens next time"],
      }),
      element("label", {
        className: "settings-check",
        children: [showViewHint, "Show the hint about the other version on the wallpaper"],
      }),
      replay,
    ),
    section(
      "Keys",
      element("p", {
        className: "settings-note",
        text:
          "demiArch binds Super, which your own desktop keeps, so the site uses Alt. Pick " +
          "any bind below; Ctrl+W/N/T and Alt+number stay with the browser.",
      }),
      keybindTable,
      resetButton,
    ),
    section(
      "Plain page",
      element("p", {
        className: "settings-note",
        text: "The same content as a normal page, for screen readers or a quick read.",
      }),
      element("a", {
        className: "button",
        text: "Open the plain page",
        attributes: { href: "/?plain" },
      }),
    ),
  );
  container.append(element("div", { className: "content-scroll", children: [root] }));
  return { destroy: () => services.keybinds?.cancelCapture() };
}
