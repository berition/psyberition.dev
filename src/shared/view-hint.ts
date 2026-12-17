import { element } from "./dom";
import { preferences } from "./preferences";

// ─── Wallpaper hint ──────────────────────────────────────────────────────────────────────────
// Small splash-style text along the top of the wallpaper that tells visitors the other version
// exists. Plain text only: it is not a control and does not switch views.

export type ViewHintKind = "desktop" | "phone";

const hintText: Record<ViewHintKind, string> = {
  desktop: "try it on your phone for Arcessa Launcher",
  phone: "open it on a desktop for demiArch",
};

export function createViewHint(kind: ViewHintKind): HTMLElement {
  return element("p", {
    className: `view-hint view-hint-${kind}`,
    text: hintText[kind],
  });
}

export function applyViewHintPreference(): void {
  const hidden = !preferences().showViewHint;
  for (const hint of document.querySelectorAll(".view-hint")) {
    (hint as HTMLElement).hidden = hidden;
  }
}
