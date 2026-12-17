// ─── dynamic-cursors ─────────────────────────────────────────────────────────────────────────
// demiArch's plugins.lua: mode "stretch" (limit 2000, activation negative_quadratic), and
// "tilt" over text (limit 2000). The pointer is drawn here so it can stretch and tilt; it is
// drawn with GoogleDot-Black, the cursor theme demiArch installs and PSY uses.

type Shape =
  | "arrow"
  | "pointer"
  | "text"
  | "move"
  | "ew-resize"
  | "ns-resize"
  | "nwse-resize"
  | "nesw-resize";

// GoogleDot-Black (ful1e5, GPL-3.0), converted from the XCursor theme at PSY's size of 24 px.
// Every GoogleDot shape is drawn on a 24 px canvas with its hotspot in the centre, at (12, 12).
const cursorDirectory = `${import.meta.env.BASE_URL}cursors/`;
const hotspot = 12;
const shapeFiles: Record<Shape, string> = {
  arrow: "default",
  pointer: "pointer",
  text: "text",
  move: "move",
  "ew-resize": "ew-resize",
  "ns-resize": "ns-resize",
  "nwse-resize": "nwse-resize",
  "nesw-resize": "nesw-resize",
};

const limit = 2000;
/** negative_quadratic: fast to start, gentle near the limit. */
const activation = (amount: number) => 1 - (1 - amount) * (1 - amount);

export class DynamicCursor {
  private readonly element: HTMLElement;
  private readonly graphic: HTMLImageElement;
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
    this.graphic = document.createElement("img");
    this.graphic.width = 24;
    this.graphic.height = 24;
    this.graphic.alt = "";
    this.graphic.draggable = false;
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
    if (shape === this.shape && this.graphic.getAttribute("src")) return;
    this.shape = shape;
    const file = shapeFiles[shape];
    this.graphic.src = `${cursorDirectory}${file}.png`;
    // The 48 px copy keeps the dot crisp on high-DPI screens.
    this.graphic.srcset = `${cursorDirectory}${file}@2x.png 2x`;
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
    let transform = `translate3d(${this.x - hotspot}px, ${this.y - hotspot}px, 0)`;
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
    this.element.style.transformOrigin = `${hotspot}px ${hotspot}px`;
    this.element.style.transform = transform;
  }
}
