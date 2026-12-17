// ─── Preferences ─────────────────────────────────────────────────────────────────────────────
// Everything the visitor changes is kept in localStorage under one key.

export type DesktopMode = "tiling" | "standard";
export type MotionPreference = "system" | "reduce" | "full";

export interface Preferences {
  hasBooted: boolean;
  skipToDesktop: boolean;
  motion: MotionPreference;
  mode: DesktopMode;
  wallpaperId: string;
  plugins: Record<string, boolean>;
  wobble: boolean;
  keybinds: Record<string, string>;
  launcherOrder: string[];
  showViewHint: boolean;
}

const storageKey = "psyberition.preferences.v1";

const defaults: Preferences = {
  hasBooted: false,
  skipToDesktop: false,
  motion: "system",
  mode: "tiling",
  wallpaperId: "demiarch-default",
  plugins: {
    "borders-plus-plus": true,
    hyprfocus: true,
    hyprbars: true,
    "dynamic-cursors": true,
  },
  wobble: true,
  keybinds: {},
  launcherOrder: [],
  showViewHint: true,
};

let cached: Preferences | null = null;

export function preferences(): Preferences {
  if (cached) return cached;
  let stored: Partial<Preferences> = {};
  try {
    stored = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Partial<Preferences>;
  } catch {
    stored = {};
  }
  cached = {
    ...defaults,
    ...stored,
    plugins: { ...defaults.plugins, ...(stored.plugins ?? {}) },
    keybinds: { ...(stored.keybinds ?? {}) },
  };
  return cached;
}

export function updatePreferences(change: Partial<Preferences>): Preferences {
  const next = { ...preferences(), ...change };
  cached = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // Private windows may refuse storage; the session still works.
  }
  return next;
}
