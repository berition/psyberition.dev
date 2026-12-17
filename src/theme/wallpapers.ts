import { applyPalette, defaultPalette } from "./palette";
import { preferences, updatePreferences } from "../shared/preferences";

// ─── Wallpapers ──────────────────────────────────────────────────────────────────────────────
// The demiArch default wallpaper plus a few abstract ones drawn here on a canvas (seeded, so
// they look the same every time), and any image the visitor picks from their own computer.

export interface Wallpaper {
  id: string;
  name: string;
  url: string;
  thumbnail: string;
}

type Painter = (context: CanvasRenderingContext2D, width: number, height: number) => void;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function glow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "transparent");
  context.globalAlpha = alpha;
  context.fillStyle = gradient;
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  context.globalAlpha = 1;
}

/** The fine diagonal hairlines of the default wallpaper, so the set feels like one family. */
function hairlines(context: CanvasRenderingContext2D, width: number, height: number): void {
  context.save();
  context.globalAlpha = 0.05;
  context.strokeStyle = "#ffffff";
  context.lineWidth = 1;
  for (let offset = -height; offset < width; offset += 9) {
    context.beginPath();
    context.moveTo(offset, height);
    context.lineTo(offset + height * 0.55, 0);
    context.stroke();
  }
  context.restore();
}

function vignette(context: CanvasRenderingContext2D, width: number, height: number): void {
  const gradient = context.createRadialGradient(
    width / 2,
    height / 2,
    height * 0.2,
    width / 2,
    height / 2,
    width * 0.75,
  );
  gradient.addColorStop(0, "rgba(0,0,0,0)");
  gradient.addColorStop(1, "rgba(0,0,0,0.65)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
}

function ribbons(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  colors: string[],
  seed: number,
): void {
  const random = seededRandom(seed);
  context.save();
  context.globalCompositeOperation = "lighter";
  for (let ribbon = 0; ribbon < 26; ribbon += 1) {
    const color = colors[ribbon % colors.length] ?? "#fff";
    const baseline = height * (0.35 + random() * 0.4);
    const amplitude = height * (0.06 + random() * 0.12);
    const frequency = 1.2 + random() * 1.6;
    const phase = random() * Math.PI * 2;
    context.beginPath();
    for (let x = -20; x <= width + 20; x += 12) {
      const y = baseline + Math.sin((x / width) * Math.PI * frequency + phase) * amplitude;
      if (x === -20) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.strokeStyle = color;
    context.globalAlpha = 0.05 + random() * 0.12;
    context.lineWidth = 1 + random() * 2.5;
    context.stroke();
  }
  context.restore();
}

const painters: { id: string; name: string; paint: Painter }[] = [
  {
    id: "nebula",
    name: "Nebula",
    paint(context, width, height) {
      context.fillStyle = "#07090f";
      context.fillRect(0, 0, width, height);
      glow(context, width * 0.22, height * 0.75, width * 0.5, "#0fb5c9", 0.55);
      glow(context, width * 0.8, height * 0.25, width * 0.45, "#b0278f", 0.5);
      glow(context, width * 0.55, height * 0.55, width * 0.25, "#4b2ccf", 0.4);
      ribbons(context, width, height, ["#40e0ff", "#ff5fc8"], 7);
      hairlines(context, width, height);
      vignette(context, width, height);
    },
  },
  {
    id: "ember",
    name: "Ember",
    paint(context, width, height) {
      context.fillStyle = "#0d0705";
      context.fillRect(0, 0, width, height);
      glow(context, width * 0.7, height * 0.8, width * 0.55, "#ff5a1f", 0.6);
      glow(context, width * 0.3, height * 0.2, width * 0.4, "#c2185b", 0.35);
      glow(context, width * 0.5, height * 1.05, width * 0.35, "#ffb000", 0.45);
      ribbons(context, width, height, ["#ff7a3d", "#ffd166"], 19);
      hairlines(context, width, height);
      vignette(context, width, height);
    },
  },
  {
    id: "moss",
    name: "Moss",
    paint(context, width, height) {
      context.fillStyle = "#060a07";
      context.fillRect(0, 0, width, height);
      glow(context, width * 0.25, height * 0.3, width * 0.5, "#2e9e5b", 0.5);
      glow(context, width * 0.85, height * 0.8, width * 0.45, "#8bc34a", 0.35);
      glow(context, width * 0.55, height * 0.6, width * 0.3, "#00796b", 0.4);
      ribbons(context, width, height, ["#7be495", "#c5e478"], 31);
      hairlines(context, width, height);
      vignette(context, width, height);
    },
  },
  {
    id: "tide",
    name: "Tide",
    paint(context, width, height) {
      const sky = context.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#02040c");
      sky.addColorStop(1, "#0a1a3a");
      context.fillStyle = sky;
      context.fillRect(0, 0, width, height);
      glow(context, width * 0.5, height * 0.95, width * 0.6, "#1e6bff", 0.55);
      glow(context, width * 0.15, height * 0.15, width * 0.3, "#6a5cff", 0.3);
      ribbons(context, width, height, ["#59a8ff", "#9ff0ff", "#7a6bff"], 43);
      hairlines(context, width, height);
      vignette(context, width, height);
    },
  },
];

export const defaultWallpaper: Wallpaper = {
  id: "demiarch-default",
  name: "demiArch",
  url: "/wallpapers/demiarch-default.webp",
  thumbnail: "/wallpapers/demiarch-default-thumb.webp",
};

const generated = new Map<string, Wallpaper>();
const uploaded = new Map<string, Wallpaper>();

async function canvasUrl(paint: Painter, width: number, height: number): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return "";
  paint(context, width, height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.9),
  );
  return blob ? URL.createObjectURL(blob) : canvas.toDataURL();
}

export async function allWallpapers(): Promise<Wallpaper[]> {
  for (const painter of painters) {
    if (generated.has(painter.id)) continue;
    const width = Math.min(2560, Math.round(screen.width * devicePixelRatio)) || 1920;
    const height = Math.round((width * 9) / 16);
    const [url, thumbnail] = await Promise.all([
      canvasUrl(painter.paint, width, height),
      canvasUrl(painter.paint, 320, 180),
    ]);
    generated.set(painter.id, { id: painter.id, name: painter.name, url, thumbnail });
  }
  return [defaultWallpaper, ...generated.values(), ...uploaded.values()];
}

export function addUploadedWallpaper(file: File): Wallpaper {
  const url = URL.createObjectURL(file);
  const wallpaper: Wallpaper = {
    id: `upload-${uploaded.size + 1}`,
    name: file.name.replace(/\.[^.]+$/, "").slice(0, 24) || "Your image",
    url,
    thumbnail: url,
  };
  uploaded.set(wallpaper.id, wallpaper);
  return wallpaper;
}

// ─── Applying a wallpaper ────────────────────────────────────────────────────────────────────

type WallpaperListener = (wallpaper: Wallpaper, sourceColor: string | null) => void;
const listeners = new Set<WallpaperListener>();
let active: Wallpaper = defaultWallpaper;

export function onWallpaperChange(listener: WallpaperListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function activeWallpaper(): Wallpaper {
  return active;
}

/** Shows the wallpaper and recolors everything from it, like demiArch's wallpaper.sh. */
export async function setWallpaper(wallpaper: Wallpaper): Promise<string | null> {
  active = wallpaper;
  let sourceColor: string | null = null;
  if (wallpaper.id === defaultWallpaper.id) {
    applyPalette(defaultPalette);
  } else {
    const { matugenFromImage } = await import("./matugen");
    const result = await matugenFromImage(wallpaper.url);
    sourceColor = result.sourceColor;
    applyPalette(result.palette);
  }
  if (!wallpaper.id.startsWith("upload-")) updatePreferences({ wallpaperId: wallpaper.id });
  for (const listener of listeners) listener(wallpaper, sourceColor);
  return sourceColor;
}

/** Restores the saved wallpaper at startup (the default needs no work at all). */
export async function restoreWallpaper(): Promise<void> {
  const savedId = preferences().wallpaperId;
  if (savedId === defaultWallpaper.id) return;
  const saved = (await allWallpapers()).find((wallpaper) => wallpaper.id === savedId);
  if (saved) await setWallpaper(saved);
}

export async function nextWallpaper(): Promise<Wallpaper> {
  const wallpapers = await allWallpapers();
  const index = wallpapers.findIndex((wallpaper) => wallpaper.id === active.id);
  const next = wallpapers[(index + 1) % wallpapers.length] ?? defaultWallpaper;
  await setWallpaper(next);
  return next;
}
