import type { IconName } from "../shared/brand";
import type { DesktopMode } from "../shared/preferences";

// ─── Shared desktop types ────────────────────────────────────────────────────────────────────

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Direction = "left" | "right" | "up" | "down";

export interface AppInstance {
  /** Moves keyboard focus into the app (the terminal's prompt, a search field). */
  focus?(): void;
  destroy?(): void;
  resized?(): void;
}

export interface AppContext {
  desktop: DesktopApi;
  windowId: number;
  setTitle(title: string): void;
  close(): void;
  /** Extra data the opener passed, such as a terminal command to run first. */
  argument?: string;
}

export interface AppDefinition {
  id: string;
  name: string;
  /** Shown in rofi under the name, and used for search. */
  description: string;
  icon: IconName;
  keywords: string[];
  singleInstance: boolean;
  /** Preferred floating size as fractions of the work area. */
  floatSize?: { width: number; height: number };
  /** Static page path this window stands for (pushState when it opens). */
  path?: string;
  /** Hidden from the launcher (opened by other means). */
  hidden?: boolean;
  mount(container: HTMLElement, context: AppContext): Promise<AppInstance> | AppInstance;
}

export interface NotificationAction {
  label: string;
  href?: string;
  run?: () => void;
}

export interface NotificationRequest {
  appName: string;
  summary: string;
  body?: string;
  icon?: IconName;
  actions?: NotificationAction[];
  /** Milliseconds before the popup hides; it stays in the control center. 0 keeps it. */
  timeout?: number;
}

export interface OpenOptions {
  workspace?: number;
  floating?: boolean;
  argument?: string;
  focus?: boolean;
}

export interface DesktopApi {
  openApp(appId: string, options?: OpenOptions): void;
  notify(request: NotificationRequest): void;
  mode(): DesktopMode;
  setMode(mode: DesktopMode): void;
  logout(): void;
  reboot(): void;
  shutdown(): void;
  openLauncher(): void;
  showCheatSheet(): void;
  listWindows(): {
    id: number;
    appId: string;
    title: string;
    workspace: number;
    floating: boolean;
    rect: Rect;
  }[];
  switchWorkspace(workspace: number): void;
  pluginEnabled(name: string): boolean;
  setPluginEnabled(name: string, enabled: boolean): void;
  wobbleEnabled(): boolean;
  setWobbleEnabled(enabled: boolean): void;
  onPluginsChange(listener: () => void): () => void;
}
