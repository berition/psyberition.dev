import {
  Hct,
  MaterialDynamicColors,
  QuantizerCelebi,
  SchemeTonalSpot,
  Score,
  hexFromArgb,
  type DynamicColor,
  type DynamicScheme,
} from "@material/material-color-utilities";
import type { Palette, PaletteToken } from "./palette";

// ─── matugen in the browser ──────────────────────────────────────────────────────────────────
// matugen's default: quantize the wallpaper (Celebi), score for a source color, build a dark
// tonal-spot scheme, and write each template's colors. The mapping below follows demiArch's
// templates: waybar.css (surface, surface_container, on_surface, outline, primary, tertiary,
// error), hyprland.lua (primary/tertiary borders, on_primary/on_tertiary inactive) and
// ghostty.conf (background = on_secondary_fixed).

const tokenColors: Record<PaletteToken, DynamicColor> = {
  surface: MaterialDynamicColors.surface,
  "surface-dim": MaterialDynamicColors.surfaceDim,
  "surface-container-low": MaterialDynamicColors.surfaceContainerLow,
  "surface-container": MaterialDynamicColors.surfaceContainer,
  "surface-container-high": MaterialDynamicColors.surfaceContainerHigh,
  "surface-container-highest": MaterialDynamicColors.surfaceContainerHighest,
  "on-surface": MaterialDynamicColors.onSurface,
  "on-surface-variant": MaterialDynamicColors.onSurfaceVariant,
  outline: MaterialDynamicColors.outline,
  "outline-variant": MaterialDynamicColors.outlineVariant,
  primary: MaterialDynamicColors.primary,
  "on-primary": MaterialDynamicColors.onPrimary,
  "primary-container": MaterialDynamicColors.primaryContainer,
  "on-primary-container": MaterialDynamicColors.onPrimaryContainer,
  secondary: MaterialDynamicColors.secondary,
  "secondary-container": MaterialDynamicColors.secondaryContainer,
  "on-secondary-container": MaterialDynamicColors.onSecondaryContainer,
  tertiary: MaterialDynamicColors.tertiary,
  "on-tertiary": MaterialDynamicColors.onTertiary,
  "tertiary-container": MaterialDynamicColors.tertiaryContainer,
  "on-tertiary-container": MaterialDynamicColors.onTertiaryContainer,
  error: MaterialDynamicColors.error,
  "on-error": MaterialDynamicColors.onError,
  "terminal-background": MaterialDynamicColors.onSecondaryFixed,
  shadow: MaterialDynamicColors.shadow,
};

export interface MatugenResult {
  sourceColor: string;
  palette: Palette;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${url}`));
    image.src = url;
  });
}

/** Reads the wallpaper at a small size; matugen also resizes before quantizing. */
function wallpaperPixels(image: HTMLImageElement): number[] {
  const longestSide = 128;
  const scale = longestSide / Math.max(image.naturalWidth, image.naturalHeight);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return [];
  context.drawImage(image, 0, 0, width, height);
  const data = context.getImageData(0, 0, width, height).data;
  const pixels: number[] = [];
  for (let index = 0; index < data.length; index += 4) {
    if ((data[index + 3] ?? 0) < 255) continue;
    const red = data[index] ?? 0;
    const green = data[index + 1] ?? 0;
    const blue = data[index + 2] ?? 0;
    pixels.push((255 << 24) | (red << 16) | (green << 8) | blue);
  }
  return pixels;
}

export function schemeToPalette(scheme: DynamicScheme): Palette {
  const palette = {} as Palette;
  for (const [token, color] of Object.entries(tokenColors) as [PaletteToken, DynamicColor][]) {
    palette[token] = hexFromArgb(color.getArgb(scheme));
  }
  return palette;
}

export async function matugenFromImage(url: string): Promise<MatugenResult> {
  const image = await loadImage(url);
  const quantized = QuantizerCelebi.quantize(wallpaperPixels(image), 128);
  const ranked = Score.score(quantized);
  const source = ranked[0] ?? 0xff4285f4;
  const scheme = new SchemeTonalSpot(Hct.fromInt(source), true, 0);
  return { sourceColor: hexFromArgb(source), palette: schemeToPalette(scheme) };
}
