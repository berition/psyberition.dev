import { element } from "../shared/dom";
import { cssCurves, durations, reducedMotion } from "../shared/motion";

// ─── rofi ────────────────────────────────────────────────────────────────────────────────────
// demiArch's launcher and power menu: 640x420 in the middle, a 3 px primary border, rounding 7,
// an input bar on surface_container and eight rows; the screen behind is dimmed and blurred.

export interface RofiEntry {
  id: string;
  name: string;
  detail?: string;
  icon?: string;
  keywords?: string[];
  run(): void;
}

function score(entry: RofiEntry, query: string): number {
  if (!query) return 1;
  const haystack = [entry.name, entry.detail ?? "", ...(entry.keywords ?? [])]
    .join(" ")
    .toLowerCase();
  const needle = query.toLowerCase();
  if (entry.name.toLowerCase().startsWith(needle)) return 3;
  if (haystack.includes(needle)) return 2;
  let position = 0;
  for (const character of needle) {
    position = haystack.indexOf(character, position);
    if (position < 0) return 0;
    position += 1;
  }
  return 1;
}

export class Rofi {
  private overlay: HTMLElement | null = null;
  private closing = false;

  constructor(private readonly container: HTMLElement) {}

  get isOpen(): boolean {
    return this.overlay !== null && !this.closing;
  }

  open(entries: RofiEntry[], placeholder: string, label: string): void {
    if (this.overlay) this.close(true);
    let selected = 0;
    let visible = entries;
    const input = element("input", {
      className: "rofi-entry",
      attributes: {
        type: "text",
        placeholder,
        "aria-label": label,
        "aria-controls": "rofi-list",
        role: "combobox",
        "aria-expanded": "true",
        autocomplete: "off",
        spellcheck: "false",
      },
    });
    const list = element("ul", {
      className: "rofi-list",
      attributes: { id: "rofi-list", role: "listbox", "aria-label": label },
    });
    const box = element("div", {
      className: "rofi-main",
      children: [element("div", { className: "rofi-inputbar", children: [input] }), list],
    });
    const overlay = element("div", {
      className: "rofi-overlay layer",
      attributes: { role: "dialog", "aria-modal": "true", "aria-label": label },
      children: [box],
    });

    const render = () => {
      list.replaceChildren(
        ...visible.slice(0, 8).map((entry, index) => {
          const item = element("li", {
            className: index === selected ? "rofi-element selected" : "rofi-element",
            attributes: {
              role: "option",
              id: `rofi-${entry.id}`,
              "aria-selected": String(index === selected),
            },
          });
          if (entry.icon)
            item.append(element("span", { className: "rofi-icon", html: entry.icon }));
          item.append(element("span", { className: "rofi-text", text: entry.name }));
          if (entry.detail)
            item.append(element("span", { className: "rofi-detail", text: entry.detail }));
          item.addEventListener("pointermove", () => {
            if (selected === index) return;
            selected = index;
            render();
          });
          item.addEventListener("click", () => activate(entry));
          return item;
        }),
      );
      const current = visible[selected];
      if (current) input.setAttribute("aria-activedescendant", `rofi-${current.id}`);
    };
    const activate = (entry: RofiEntry | undefined) => {
      if (!entry) return;
      this.close();
      entry.run();
    };
    input.addEventListener("input", () => {
      const query = input.value.trim();
      visible = entries
        .map((entry) => ({ entry, rank: score(entry, query) }))
        .filter(({ rank }) => rank > 0)
        .sort((first, second) => second.rank - first.rank)
        .map(({ entry }) => entry);
      selected = 0;
      render();
    });
    input.addEventListener("keydown", (event) => {
      const count = Math.min(8, visible.length);
      if (event.key === "ArrowDown" || (event.key === "Tab" && !event.shiftKey)) {
        event.preventDefault();
        selected = count ? (selected + 1) % count : 0;
        render();
      } else if (event.key === "ArrowUp" || (event.key === "Tab" && event.shiftKey)) {
        event.preventDefault();
        selected = count ? (selected + count - 1) % count : 0;
        render();
      } else if (event.key === "Enter") {
        event.preventDefault();
        activate(visible[selected]);
      } else if (event.key === "Escape") {
        event.preventDefault();
        this.close();
      }
    });
    overlay.addEventListener("pointerdown", (event) => {
      if (event.target === overlay) this.close();
    });

    render();
    this.overlay = overlay;
    this.closing = false;
    this.container.append(overlay);
    document.body.classList.add("overlay-open");
    overlay.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: reducedMotion() ? 0 : durations.layersIn,
      easing: cssCurves.easeOutQuint,
    });
    input.focus({ preventScroll: true });
  }

  close(immediately = false): void {
    const overlay = this.overlay;
    if (!overlay || this.closing) return;
    this.closing = true;
    document.body.classList.remove("overlay-open");
    const done = () => {
      overlay.remove();
      if (this.overlay === overlay) this.overlay = null;
      this.closing = false;
    };
    if (immediately || reducedMotion()) {
      done();
      return;
    }
    overlay
      .animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: durations.layersOut,
        easing: "linear",
      })
      .finished.then(done, done);
  }
}
