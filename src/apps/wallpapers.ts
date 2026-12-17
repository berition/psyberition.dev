import type { AppContext, AppInstance } from "../desktop/types";
import { element } from "../shared/dom";
import { currentPalette, onPaletteChange, type PaletteToken } from "../theme/palette";
import {
  activeWallpaper,
  addUploadedWallpaper,
  allWallpapers,
  setWallpaper,
  type Wallpaper,
} from "../theme/wallpapers";

// ─── Wallpapers ──────────────────────────────────────────────────────────────────────────────
// Picking a wallpaper runs matugen on it (in the browser) and recolors everything, the way
// demiArch's wallpaper.sh does on Super+Alt+B.

const shownTokens: PaletteToken[] = [
  "primary",
  "secondary",
  "tertiary",
  "error",
  "surface",
  "surface-container",
  "on-surface",
  "outline",
];

export function mountWallpapers(container: HTMLElement, context: AppContext): AppInstance {
  const grid = element("div", {
    className: "wallpaper-grid",
    attributes: { role: "listbox", "aria-label": "Wallpapers" },
  });
  const status = element("p", {
    className: "wallpaper-status",
    attributes: { "aria-live": "polite" },
  });
  const swatches = element("div", { className: "wallpaper-swatches" });

  const renderSwatches = () => {
    const palette = currentPalette();
    swatches.replaceChildren(
      ...shownTokens.map((token) =>
        element("div", {
          className: "wallpaper-swatch",
          children: [
            element("span", {
              className: "swatch-color",
              attributes: {
                style: `background:${palette[token]}`,
              },
            }),
            element("span", { className: "swatch-name", text: token }),
            element("code", { text: palette[token] }),
          ],
        }),
      ),
    );
  };

  const choose = async (wallpaper: Wallpaper) => {
    status.textContent = `matugen image ${wallpaper.name}\u2026`;
    const started = performance.now();
    const source = await setWallpaper(wallpaper);
    const elapsed = Math.round(performance.now() - started);
    status.textContent = source
      ? `matugen: source color ${source}, scheme tonal spot (dark), ${elapsed} ms`
      : "demiArch default: the berition palette, before matugen first runs";
    context.desktop.notify({
      appName: "matugen",
      summary: `Colors from ${wallpaper.name}`,
      body: source
        ? `Source color ${source}. Borders, bar, terminal and launcher updated.`
        : "Back to the berition palette.",
      icon: "wallpapers",
      timeout: 3500,
    });
    await render();
  };

  const render = async () => {
    const wallpapers = await allWallpapers();
    grid.replaceChildren(
      ...wallpapers.map((wallpaper) => {
        const selected = wallpaper.id === activeWallpaper().id;
        const button = element("button", {
          className: `wallpaper-option${selected ? " selected" : ""}`,
          attributes: {
            type: "button",
            role: "option",
            "aria-selected": String(selected),
            "aria-label": wallpaper.name,
          },
          children: [
            element("img", {
              attributes: { src: wallpaper.thumbnail, alt: "", width: "160", height: "90" },
            }),
            element("span", { text: wallpaper.name }),
          ],
        });
        button.addEventListener("click", () => void choose(wallpaper));
        return button;
      }),
    );
  };

  const upload = element("input", {
    attributes: {
      type: "file",
      accept: "image/*",
      "aria-label": "Use an image from your computer",
    },
  });
  upload.addEventListener("change", () => {
    const file = upload.files?.[0];
    if (file) void choose(addUploadedWallpaper(file));
  });

  const unsubscribe = onPaletteChange(renderSwatches);
  renderSwatches();
  void render();
  container.append(
    element("div", {
      className: "content-scroll",
      children: [
        element("div", {
          className: "wallpapers-app",
          children: [
            element("h2", { text: "Wallpaper" }),
            element("p", {
              className: "settings-note",
              text:
                "Each picture recolors the desktop " +
                "with Material You extraction, like demiArch's matugen. Nothing is uploaded.",
            }),
            grid,
            element("label", {
              className: "button upload-button",
              children: ["Use your own image\u2026", upload],
            }),
            status,
            element("h3", { text: "Current colors" }),
            swatches,
          ],
        }),
      ],
    }),
  );
  return { destroy: unsubscribe };
}
