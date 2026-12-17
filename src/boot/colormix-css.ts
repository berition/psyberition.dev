import "../styles/ly-css.css";

// ─── ly's colormix background, CSS version ───────────────────────────────────────────────────
// A cheap stand-in for the canvas ColorMix. Three still frames of the real colormix (same
// colors, same cell texture) are stacked, and CSS slowly crossfades between them while each
// drifts, turns and scales a little. Only opacity and transform animate, so the compositor
// moves cached layers and nothing repaints every frame. ?ly=css selects it.

export interface CssColorMix {
  element: HTMLElement;
  stop(): void;
}

export function createCssColorMix(animate: boolean): CssColorMix {
  const root = document.createElement("div");
  root.className = "ly-css";
  root.setAttribute("aria-hidden", "true");
  for (const name of ["a", "b", "c"]) {
    const layer = document.createElement("div");
    layer.className = `ly-css-frame ly-css-${name}`;
    root.append(layer);
  }
  if (!animate) root.classList.add("still");
  return {
    element: root,
    stop() {
      root.classList.add("still");
    },
  };
}
