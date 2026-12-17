import type { Keybinds } from "./keybinds";

// ─── Services shared with apps ───────────────────────────────────────────────────────────────
// Filled in by the session once the desktop is up, so lazily loaded apps can reach them.

export const services: { keybinds: Keybinds | null } = { keybinds: null };
