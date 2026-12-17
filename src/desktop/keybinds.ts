import { preferences, updatePreferences } from "../shared/preferences";

// ─── Keybinds ────────────────────────────────────────────────────────────────────────────────
// demiArch binds Super, which the visitor's own desktop keeps for itself, and browsers keep
// Ctrl+Shift+W/N/T. So the site moves the binds to Alt, and workspaces to Alt+Shift+number
// (plain Alt+number switches tabs in some browsers). Every bind can be changed in Settings.

export interface KeybindAction {
  id: string;
  label: string;
  group: "Apps" | "Windows" | "Focus" | "Workspaces" | "Desktop";
  defaultCombo: string;
  run(): void;
}

const codeNames: Record<string, string> = {
  Enter: "Enter",
  Space: "Space",
  Tab: "Tab",
  Escape: "Escape",
  Backspace: "Backspace",
  Slash: "/",
  Backslash: "\\",
  Period: ".",
  Comma: ",",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  ArrowUp: "Up",
  ArrowDown: "Down",
};

/** Turns a key event into a combo like "Alt+Shift+1", using physical keys for layouts. */
export function comboFromEvent(event: KeyboardEvent): string | null {
  const code = event.code;
  let key: string | undefined;
  if (code.startsWith("Key")) key = code.slice(3);
  else if (code.startsWith("Digit")) key = code.slice(5);
  else if (/^F\d+$/.test(code)) key = code;
  else key = codeNames[code];
  if (!key) return null;
  const parts: string[] = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  if (event.metaKey) parts.push("Super");
  parts.push(key);
  return parts.join("+");
}

const reservedByBrowsers = new Set([
  "Ctrl+W",
  "Ctrl+Shift+W",
  "Ctrl+N",
  "Ctrl+Shift+N",
  "Ctrl+T",
  "Ctrl+Shift+T",
  "Ctrl+Tab",
  "Ctrl+Shift+Tab",
  "Alt+F4",
  "Alt+Tab",
  "Super+L",
]);

export function isReserved(combo: string): boolean {
  return reservedByBrowsers.has(combo) || /^Alt\+\d$/.test(combo) || /^Ctrl\+\d$/.test(combo);
}

export class Keybinds {
  private readonly actions = new Map<string, KeybindAction>();
  private capturing: ((combo: string) => void) | null = null;
  enabled = true;
  private readonly listeners = new Set<() => void>();

  constructor(actions: KeybindAction[]) {
    for (const action of actions) this.actions.set(action.id, action);
    addEventListener("keydown", (event) => this.handle(event), { capture: true });
  }

  onChange(listener: () => void): void {
    this.listeners.add(listener);
  }

  list(): (KeybindAction & { combo: string })[] {
    return [...this.actions.values()].map((action) => ({
      ...action,
      combo: this.comboFor(action.id),
    }));
  }

  comboFor(actionId: string): string {
    const action = this.actions.get(actionId);
    return preferences().keybinds[actionId] ?? action?.defaultCombo ?? "";
  }

  /** The next key combo pressed is handed to the callback instead of running a bind. */
  capture(callback: (combo: string) => void): void {
    this.capturing = callback;
  }

  cancelCapture(): void {
    this.capturing = null;
  }

  rebind(actionId: string, combo: string): void {
    const keybinds = { ...preferences().keybinds };
    for (const [otherId] of this.actions) {
      if (otherId !== actionId && this.comboFor(otherId) === combo) keybinds[otherId] = "";
    }
    keybinds[actionId] = combo;
    updatePreferences({ keybinds });
    for (const listener of this.listeners) listener();
  }

  resetAll(): void {
    updatePreferences({ keybinds: {} });
    for (const listener of this.listeners) listener();
  }

  private handle(event: KeyboardEvent): void {
    if (["Alt", "Shift", "Control", "Meta"].includes(event.key)) return;
    const combo = comboFromEvent(event);
    if (!combo) return;
    if (this.capturing) {
      if (combo === "Escape") {
        this.capturing = null;
        event.preventDefault();
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const callback = this.capturing;
      this.capturing = null;
      callback(combo);
      return;
    }
    if (!this.enabled) return;
    for (const action of this.actions.values()) {
      if (this.comboFor(action.id) === combo) {
        event.preventDefault();
        event.stopPropagation();
        action.run();
        return;
      }
    }
  }
}
