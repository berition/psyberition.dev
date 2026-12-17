import { services } from "../desktop/services";
import type { AppInstance } from "../desktop/types";
import { element } from "../shared/dom";

// ─── Keys ────────────────────────────────────────────────────────────────────────────────────
// demiArch shows its keys with Super+/; here it's Alt+/ and it follows any remapping.

function keyCaps(combo: string): HTMLElement {
  const holder = element("span", { className: "key-caps" });
  if (!combo) {
    holder.append(element("span", { className: "settings-note", text: "unbound" }));
    return holder;
  }
  combo.split("+").forEach((part, index) => {
    if (index > 0) holder.append("+");
    holder.append(element("kbd", { text: part }));
  });
  return holder;
}

export function mountKeys(container: HTMLElement): AppInstance {
  const root = element("div", { className: "keys-app" });
  const render = () => {
    const actions = services.keybinds?.list() ?? [];
    const groups = new Map<string, typeof actions>();
    for (const action of actions) {
      const list = groups.get(action.group) ?? [];
      list.push(action);
      groups.set(action.group, list);
    }
    root.replaceChildren(element("h2", { text: "Keys" }));
    for (const [group, list] of groups) {
      const table = element("dl", { className: "keys-list" });
      for (const action of list) {
        table.append(
          element("dt", { children: [keyCaps(action.combo)] }),
          element("dd", { text: action.label }),
        );
      }
      root.append(element("section", { children: [element("h3", { text: group }), table] }));
    }
    const mouse = element("dl", { className: "keys-list" });
    for (const [keys, text] of [
      ["Alt+drag", "move any window (a tiled one drops into the layout)"],
      ["Title bar drag", "move a window on the standard desktop (it wobbles)"],
      ["Edge drag", "resize a floating window"],
      ["Double-click bar", "maximize (standard)"],
    ] as const) {
      mouse.append(
        element("dt", { children: [element("kbd", { text: keys })] }),
        element("dd", { text }),
      );
    }
    root.append(element("section", { children: [element("h3", { text: "Mouse" }), mouse] }));
  };
  render();
  services.keybinds?.onChange(render);
  container.append(element("div", { className: "content-scroll", children: [root] }));
  return {};
}
