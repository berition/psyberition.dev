import type { Rect } from "./types";

// ─── Tiling layout: Hyprland's master layout, orientation "center" ───────────────────────────
// demiArch tiling/mode.lua: mfact 0.4, slave_count_for_center_master 3, and
// single_window_aspect_ratio 4:3. With fewer than three stack windows the master sits on the
// left; from three on it moves to the middle and the stack alternates right and left.
// gaps_in 8 (16 between windows) and gaps_out 16 come from visuals.lua.

export interface MasterLayoutOptions {
  masterFactor: number;
  centerFromStackCount: number;
  gapsInner: number;
  singleAspect: [number, number] | null;
}

export const demiarchMaster: MasterLayoutOptions = {
  masterFactor: 0.4,
  centerFromStackCount: 3,
  gapsInner: 8,
  singleAspect: [4, 3],
};

function stackColumn(ids: number[], column: Rect, gap: number, result: Map<number, Rect>) {
  if (ids.length === 0) return;
  const totalGap = gap * 2 * (ids.length - 1);
  const height = (column.height - totalGap) / ids.length;
  ids.forEach((id, index) => {
    result.set(id, {
      x: column.x,
      y: column.y + index * (height + gap * 2),
      width: column.width,
      height,
    });
  });
}

/** area is the work area already inset by gaps_out. */
export function masterLayout(
  ids: number[],
  area: Rect,
  options: MasterLayoutOptions = demiarchMaster,
): Map<number, Rect> {
  const result = new Map<number, Rect>();
  const gap = options.gapsInner;
  const [master, ...stack] = ids;
  if (master === undefined) return result;

  if (stack.length === 0) {
    if (!options.singleAspect) {
      result.set(master, { ...area });
      return result;
    }
    const [aspectWidth, aspectHeight] = options.singleAspect;
    let width = area.width;
    let height = (width * aspectHeight) / aspectWidth;
    if (height > area.height) {
      height = area.height;
      width = (height * aspectWidth) / aspectHeight;
    }
    result.set(master, {
      x: area.x + (area.width - width) / 2,
      y: area.y + (area.height - height) / 2,
      width,
      height,
    });
    return result;
  }

  if (stack.length < options.centerFromStackCount) {
    const masterWidth = area.width * options.masterFactor - gap;
    result.set(master, { x: area.x, y: area.y, width: masterWidth, height: area.height });
    stackColumn(
      stack,
      {
        x: area.x + masterWidth + gap * 2,
        y: area.y,
        width: area.width - masterWidth - gap * 2,
        height: area.height,
      },
      gap,
      result,
    );
    return result;
  }

  const masterWidth = area.width * options.masterFactor;
  const sideWidth = (area.width - masterWidth) / 2 - gap * 2;
  const right = stack.filter((_id, index) => index % 2 === 0);
  const left = stack.filter((_id, index) => index % 2 === 1);
  result.set(master, {
    x: area.x + sideWidth + gap * 2,
    y: area.y,
    width: masterWidth,
    height: area.height,
  });
  stackColumn(
    left,
    { x: area.x, y: area.y, width: sideWidth, height: area.height },
    gap,
    result,
  );
  stackColumn(
    right,
    {
      x: area.x + area.width - sideWidth,
      y: area.y,
      width: sideWidth,
      height: area.height,
    },
    gap,
    result,
  );
  return result;
}

export function rectCenter(rect: Rect): { x: number; y: number } {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

export function containsPoint(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && y >= rect.y && x <= rect.x + rect.width && y <= rect.y + rect.height;
}
