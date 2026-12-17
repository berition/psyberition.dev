// ─── Palette tokens ──────────────────────────────────────────────────────────────────────────
// Named like matugen's Material colors. The defaults are the berition palette that demiArch
// ships before matugen first runs (waybar/colors.css, rofi, swaync, spicetify defaults).

export const paletteTokens = [
  "surface",
  "surface-dim",
  "surface-container-low",
  "surface-container",
  "surface-container-high",
  "surface-container-highest",
  "on-surface",
  "on-surface-variant",
  "outline",
  "outline-variant",
  "primary",
  "on-primary",
  "primary-container",
  "on-primary-container",
  "secondary",
  "secondary-container",
  "on-secondary-container",
  "tertiary",
  "on-tertiary",
  "tertiary-container",
  "on-tertiary-container",
  "error",
  "on-error",
  "terminal-background",
  "shadow",
] as const;

export type PaletteToken = (typeof paletteTokens)[number];
export type Palette = Record<PaletteToken, string>;

export const defaultPalette: Palette = {
  surface: "#131318",
  "surface-dim": "#131318",
  "surface-container-low": "#1b1b21",
  "surface-container": "#1f1f25",
  "surface-container-high": "#2a292f",
  "surface-container-highest": "#35343a",
  "on-surface": "#e4e1e9",
  "on-surface-variant": "#c7c5d0",
  outline: "#918f9a",
  "outline-variant": "#46464f",
  primary: "#c1c1ff",
  "on-primary": "#292a60",
  "primary-container": "#404178",
  "on-primary-container": "#e1dfff",
  secondary: "#c6c4dd",
  "secondary-container": "#454559",
  "on-secondary-container": "#e2e0f9",
  tertiary: "#e9b9d3",
  "on-tertiary": "#46263a",
  "tertiary-container": "#5f3c51",
  "on-tertiary-container": "#ffd8ec",
  error: "#ffb4ab",
  "on-error": "#690005",
  "terminal-background": "#271624",
  shadow: "#0a0a10",
};

let current: Palette = { ...defaultPalette };

export function currentPalette(): Palette {
  return current;
}

const listeners = new Set<(palette: Palette) => void>();

export function onPaletteChange(listener: (palette: Palette) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function applyPalette(palette: Palette): void {
  current = palette;
  const style = document.documentElement.style;
  for (const token of paletteTokens) style.setProperty(`--${token}`, palette[token]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette.surface);
  for (const listener of listeners) listener(palette);
}

export function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1, 7), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function withAlpha(hex: string, alpha: number): string {
  const [red, green, blue] = hexToRgb(hex);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}
