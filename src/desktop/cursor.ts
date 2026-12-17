// ─── dynamic-cursors ─────────────────────────────────────────────────────────────────────────
// demiArch's plugins.lua: mode "stretch" (limit 2000, activation negative_quadratic), and
// "tilt" over text (limit 2000). The pointer is drawn here so it can stretch and tilt; it is
// shaped after GoogleDot-Black, the cursor theme demiArch installs.

type Shape =
  | "arrow"
  | "pointer"
  | "text"
  | "move"
  | "ew-resize"
  | "ns-resize"
  | "nwse-resize"
  | "nesw-resize";

const outline = 'stroke="#fff" stroke-width="1.6" stroke-linejoin="round"';
const shapes: Record<Shape, { svg: string; hotspotX: number; hotspotY: number }> = {
  arrow: {
    hotspotX: 3,
    hotspotY: 2,
    svg: `<path d="M3 2l15.5 13.2-7.3.6 4.3 8.8-3.3 1.6-4.3-8.9L3 22.4z" ` +
      `fill="#111" ${outline}/>`,
  },
  pointer: {
    hotspotX: 9,
    hotspotY: 2,
    svg:
      `<path d="M9 2a2 2 0 0 1 2 2v7.2l1-.3a2 2 0 0 1 2.2 1.1l.3-.2a2 2 0 0 1 2.6 1l.4-.1` +
      `a2 2 0 0 1 2.5 1.6l.4 4.2c.3 3.4-1.8 6.5-5.8 6.5h-1.8c-2 0-3.6-.9-4.7-2.5L4.4 17` +
      `a1.9 1.9 0 0 1 2.6-2.6L7 14.3V4a2 2 0 0 1 2-2z" fill="#111" ${outline}/>`,
  },
  text: {
    hotspotX: 12,
    hotspotY: 12,
    svg:
      '<path d="M8 3h3l1 1 1-1h3M12 4v16M8 21h3l1-1 1 1h3" fill="none" stroke="#fff" ' +
      'stroke-width="4" stroke-linecap="round"/><path d="M8 3h3l1 1 1-1h3M12 4v16M8 21h3l1-1 ' +
      '1 1h3" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round"/>',
  },
  move: {
    hotspotX: 12,
    hotspotY: 12,
    svg:
      `<path d="M12 1l4 4h-3v6h6V8l4 4-4 4v-3h-6v6h3l-4 4-4-4h3v-6H5v3l-4-4 4-4v3h6V5H8z" ` +
      `fill="#111" ${outline}/>`,
  },
  "ew-resize": {
    hotspotX: 12,
    hotspotY: 12,
    svg: `<path d="M1 12l5-5v3h12V7l5 5-5 5v-3H6v3z" fill="#111" ${outline}/>`,
  },
  "ns-resize": {
    hotspotX: 12,
    hotspotY: 12,
    svg: `<path d="M12 1l5 5h-3v12h3l-5 5-5-5h3V6H7z" fill="#111" ${outline}/>`,
  },
  "nwse-resize": {
    hotspotX: 12,
    hotspotY: 12,
    svg: `<path d="M3 3h7l-2.5 2.5 11 11L21 14v7h-7l2.5-2.5-11-11L3 10z" ` +
      `fill="#111" ${outline}/>`,
  },
  "nesw-resize": {
    hotspotX: 12,
    hotspotY: 12,
    svg: `<path d="M21 3h-7l2.5 2.5-11 11L3 14v7h7l-2.5-2.5 11-11L21 10z" ` +
      `fill="#111" ${outline}/>`,
  },
};

const limit = 2000;
/** negative_quadratic: fast to start, gentle near the limit. */
const activation = (amount: number) => 1 - (1 - amount) * (1 - amount);

export class DynamicCursor {
  private readonly element: HTMLElement;
  private readonly graphic: SVGSVGElement;
  private shape: Shape = "arrow";
  private x = -100;
  private y = -100;
  private velocityX = 0;
  private velocityY = 0;
  private lastTime = 0;
  private frameHandle = 0;
  private enabledPlugin = true;
  private hiddenByKeyboard = false;
  private readonly finePointer = matchMedia("(pointer: fine)");

  constructor(
    container: HTMLElement,
    private readonly shapeOverride: () => Shape | null,
  ) {
    this.element = document.createElement("div");
    this.element.className = "dynamic-cursor";
    this.element.setAttribute("aria-hidden", "true");
    this.graphic = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.graphic.setAttribute("viewBox", "0 0 24 24");
    this.graphic.setAttribute("width", "24");
    this.graphic.setAttribute("height", "24");
    this.element.append(this.graphic);
    container.append(this.element);
    this.setShape("arrow");
    addEventListener("pointermove", (event) => this.onMove(event), { passive: true });
    addEventListener("pointerdown", (event) => this.onMove(event), { passive: true });
    addEventListener("keydown", (event) => {
      if (event.key.length === 1 && document.body.dataset.mode === "tiling") {
        this.hiddenByKeyboard = true;
        this.element.classList.add("hidden");
      }
    });
    document.documentElement.addEventListener("pointerleave", () => {
      this.element.classList.add("hidden");
    });
    this.updateActive();
    this.finePointer.addEventListener("change", () => this.updateActive());
  }

  private updateActive(): void {
    const active = this.finePointer.matches;
    document.body.classList.toggle("custom-cursor", active);
    this.element.hidden = !active;
  }

  setPluginEnabled(enabled: boolean): void {
    this.enabledPlugin = enabled;
    if (!enabled) this.paint(0, 0);
  }

  private setShape(shape: Shape): void {
    if (shape === this.shape && this.graphic.innerHTML) return;
    this.shape = shape;
    this.graphic.innerHTML = shapes[shape].svg;
  }

  private shapeAt(target: Element | null): Shape {
    const override = this.shapeOverride();
    if (override) return override;
    if (!target) return "arrow";
    const zone = target.closest<HTMLElement>("[data-cursor]");
    if (zone?.dataset.cursor) return zone.dataset.cursor as Shape;
    if (target.closest("a, button, [role=button], [role=option], label, summary, select")) {
      return "pointer";
    }
    if (
      target.closest(
        "input, textarea, [contenteditable], .terminal, p, li, dd, h1, h2, h3, pre, code",
      )
    ) {
      return "text";
    }
    return "arrow";
  }

  private onMove(event: PointerEvent): void {
    if (event.pointerType !== "mouse") return;
    const now = event.timeStamp || performance.now();
    const elapsed = Math.max(1, now - this.lastTime) / 1000;
    if (this.lastTime) {
      const smoothing = 0.35;
      this.velocityX += ((event.clientX - this.x) / elapsed - this.velocityX) * smoothing;
      this.velocityY += ((event.clientY - this.y) / elapsed - this.velocityY) * smoothing;
    }
    this.lastTime = now;
    this.x = event.clientX;
    this.y = event.clientY;
    if (this.hiddenByKeyboard) {
      this.hiddenByKeyboard = false;
    }
    this.element.classList.remove("hidden");
    this.setShape(this.shapeAt(event.target as Element | null));
    this.schedule();
  }

  private schedule(): void {
    if (this.frameHandle) return;
    this.frameHandle = requestAnimationFrame(() => {
      this.frameHandle = 0;
      const sinceMove = (performance.now() - this.lastTime) / 1000;
      // The stretch relaxes quickly once the mouse stops.
      const decay = Math.exp(-sinceMove * 18);
      this.paint(this.velocityX * decay, this.velocityY * decay);
      if (decay > 0.02) this.schedule();
      else {
        this.velocityX = 0;
        this.velocityY = 0;
      }
    });
  }

  private paint(velocityX: number, velocityY: number): void {
    const { hotspotX, hotspotY } = shapes[this.shape];
    let transform = `translate3d(${this.x - hotspotX}px, ${this.y - hotspotY}px, 0)`;
    if (this.enabledPlugin) {
      if (this.shape === "text") {
        const amount = activation(Math.min(1, Math.abs(velocityX) / limit));
        transform += ` rotate(${Math.sign(velocityX) * amount * 35}deg)`;
      } else {
        const speed = Math.hypot(velocityX, velocityY);
        const amount = activation(Math.min(1, speed / limit));
        if (amount > 0.01) {
          const angle = Math.atan2(velocityY, velocityX) * (180 / Math.PI);
          transform +=
            ` rotate(${angle}deg) scale(${1 + amount * 0.9}, ${1 - amount * 0.25})` +
            ` rotate(${-angle}deg)`;
        }
      }
    }
    this.element.style.transformOrigin = `${hotspotX}px ${hotspotY}px`;
    this.element.style.transform = transform;
  }
}
