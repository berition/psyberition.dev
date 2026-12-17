import type { CellMetrics } from "./cells";
import { terminalFont } from "./cells";

// ─── ly's colormix animation ─────────────────────────────────────────────────────────────────
// A port of ly's ColorMix: every cell runs a small domain-warp and picks one of twelve
// (glyph, foreground, background) pairs from the three colors in demiArch's config.ini:
// colormix_col1 #141218, colormix_col2 #3a2380, colormix_col3 #764a9e.

const shadeGlyphs = ["\u2588", "\u2593", "\u2592", "\u2591"];
const timeScale = 0.01;

export interface ColorMixOptions {
  colors: [string, string, string];
  framesPerSecond: number;
  animate: boolean;
}

export class ColorMix {
  private readonly context: CanvasRenderingContext2D;
  private readonly tiles: HTMLCanvasElement[] = [];
  private frames = 0;
  private timer = 0;
  private onVisibility: () => void = () => undefined;
  private lastDraw = 0;
  private running = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly metrics: CellMetrics,
    private readonly options: ColorMixOptions,
  ) {
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("2D canvas unavailable");
    this.context = context;
    this.resize();
    this.buildTiles();
  }

  private resize(): void {
    // Drawn at 1x: the background is soft blocks, so a HiDPI backing store only costs time.
    const ratio = 0.5;
    this.canvas.width = Math.ceil(this.metrics.columns * this.metrics.width * ratio);
    this.canvas.height = Math.ceil(this.metrics.rows * this.metrics.height * ratio);
    this.canvas.style.width = `${this.metrics.columns * this.metrics.width}px`;
    this.canvas.style.height = `${this.metrics.rows * this.metrics.height}px`;
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /** Pre-renders the twelve palette cells, so each frame is only image copies. */
  private buildTiles(): void {
    const [first, second, third] = this.options.colors;
    const pairs: [string, string][] = [
      [first, second],
      [second, third],
      [third, first],
    ];
    for (const [foreground, background] of pairs) {
      for (const glyph of shadeGlyphs) {
        const tile = document.createElement("canvas");
        const ratio = 0.5;
        tile.width = Math.ceil(this.metrics.width * ratio);
        tile.height = Math.ceil(this.metrics.height * ratio);
        const context = tile.getContext("2d");
        if (!context) continue;
        context.scale(ratio, ratio);
        context.fillStyle = background;
        context.fillRect(0, 0, this.metrics.width + 1, this.metrics.height + 1);
        context.fillStyle = foreground;
        context.font = `${this.metrics.height}px ${terminalFont}`;
        context.textBaseline = "top";
        context.save();
        context.scale(this.metrics.width / (this.metrics.height * 0.6), 1);
        context.fillText(glyph, 0, -this.metrics.height * 0.06);
        context.restore();
        this.tiles.push(tile);
      }
    }
  }

  draw(): void {
    this.frames += 1;
    const time = this.frames * timeScale;
    const { columns, rows, width, height } = this.metrics;
    const shortest = Math.min(columns, rows);
    for (let x = 0; x < columns; x += 1) {
      for (let y = 0; y < rows; y += 1) {
        let uvX = (x * 2 - columns) / shortest;
        let uvY = (y * 2 - rows) / shortest;
        let uv2X = uvX + uvY;
        let uv2Y = uvX + uvY;
        for (let iteration = 0; iteration < 3; iteration += 1) {
          const length = Math.hypot(uvX, uvY);
          uv2X += uvX + length;
          uv2Y += uvY + length;
          uvX += 0.5 * Math.cos(time + uv2Y * 0.2);
          uvY += 0.5 * Math.sin(time + uv2X * 0.2);
          const warp = Math.cos(uvX + uvY) - Math.sin(uvX * 0.7 - uvY);
          uvX -= warp;
          uvY -= warp;
        }
        const index = Math.floor(Math.hypot(uvX, uvY) * 5) % this.tiles.length;
        const tile = this.tiles[index];
        if (tile)
          this.context.drawImage(tile, x * width, y * height, width + 0.5, height + 0.5);
      }
    }
  }

  start(): void {
    this.draw();
    if (!this.options.animate) return;
    this.running = true;
    const interval = 1000 / this.options.framesPerSecond;
    const loop = (now: number) => {
      if (!this.running) return;
      if (now - this.lastDraw >= interval) {
        this.lastDraw = now;
        this.draw();
      }
        if (this.running) {
          this.timer = window.setTimeout(() => loop(performance.now()), interval);
        }
    };
    this.onVisibility = () => {
      window.clearTimeout(this.timer);
      if (!document.hidden && this.running) loop(performance.now());
    };
    document.addEventListener("visibilitychange", this.onVisibility);
    this.timer = window.setTimeout(() => loop(performance.now()), interval);
  }

  stop(): void {
    this.running = false;
    window.clearTimeout(this.timer);
    document.removeEventListener("visibilitychange", this.onVisibility);
  }
}
