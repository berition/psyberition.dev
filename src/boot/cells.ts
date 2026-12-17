// ─── Terminal cell metrics ───────────────────────────────────────────────────────────────────
// The boot screens are text-mode, so everything lines up on one character grid.

export interface CellMetrics {
  width: number;
  height: number;
  fontSize: number;
  columns: number;
  rows: number;
}

export const terminalFont = '"Maple Mono NF", "JetBrains Mono", ui-monospace, monospace';

export async function measureCells(fontSize: number): Promise<CellMetrics> {
  try {
    await document.fonts.load(`${fontSize}px "Maple Mono NF"`);
  } catch {
    // The fallback monospace is measured instead.
  }
  const probe = document.createElement("span");
  probe.textContent = "M".repeat(100);
  probe.style.cssText =
    "position:absolute;visibility:hidden;white-space:pre;" +
    `font:${fontSize}px ${terminalFont}`;
  document.body.append(probe);
  const width = probe.getBoundingClientRect().width / 100;
  probe.remove();
  const height = Math.round(fontSize * 1.25);
  return {
    width,
    height,
    fontSize,
    columns: Math.floor(innerWidth / width),
    rows: Math.floor(innerHeight / height),
  };
}
