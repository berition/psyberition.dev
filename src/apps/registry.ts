import aboutHtml from "../../content/about.html?raw";
import arcessaHtml from "../../content/arcessa.html?raw";
import demiarchHtml from "../../content/demiarch.html?raw";
import softwareHtml from "../../content/software.html?raw";
import type { AppDefinition } from "../desktop/types";

// ─── Apps ────────────────────────────────────────────────────────────────────────────────────
// Each app's code loads the first time it opens.

const content =
  (html: string): AppDefinition["mount"] =>
  async (container, context) =>
    (await import("./content-window")).mountContent(container, html, context);

export const apps: AppDefinition[] = [
  {
    id: "terminal",
    name: "Ghostty",
    description: "Terminal (nushell)",
    icon: "terminal",
    keywords: ["terminal", "shell", "nushell", "console", "command"],
    singleInstance: false,
    floatSize: { width: 0.46, height: 0.55 },
    mount: async (container, context) =>
      (await import("./terminal/terminal")).mountTerminal(container, context),
  },
  {
    id: "about",
    name: "About PSYberition",
    description: "Who builds this",
    icon: "about",
    keywords: ["about", "me", "psy", "developer", "resume", "stack"],
    singleInstance: true,
    path: "/",
    mount: content(aboutHtml),
  },
  {
    id: "arcessa",
    name: "Arcessa Launcher",
    description: "Android launcher",
    icon: "arcessa",
    keywords: ["android", "launcher", "kotlin", "compose", "app"],
    singleInstance: true,
    path: "/arcessa/",
    mount: content(arcessaHtml),
  },
  {
    id: "demiarch",
    name: "demiArch",
    description: "Arch-based Linux distro",
    icon: "demiarch",
    keywords: ["linux", "arch", "distro", "hyprland", "install"],
    singleInstance: true,
    path: "/demiarch/",
    mount: content(demiarchHtml),
  },
  {
    id: "software",
    name: "Software",
    description: "All projects",
    icon: "software",
    keywords: ["godot", "software", "games", "gdscript"],
    singleInstance: true,
    mount: content(softwareHtml),
  },
  {
    id: "wiki",
    name: "demiArch Wiki",
    description: "demiArch documentation",
    icon: "wiki",
    keywords: ["wiki", "docs", "documentation", "guide", "demiarch", "help"],
    singleInstance: true,
    floatSize: { width: 0.62, height: 0.78 },
    mount: async (container) => (await import("./wiki")).mountWiki(container),
  },
  {
    id: "plugins",
    name: "Plugins",
    description: "plugins.sh",
    icon: "plugins",
    keywords: ["hyprland", "plugins", "wobble", "hyprbars", "hyprfocus", "cursor"],
    singleInstance: true,
    floatSize: { width: 0.42, height: 0.7 },
    mount: async (container, context) =>
      (await import("./plugins")).mountPlugins(container, context),
  },
  {
    id: "wallpapers",
    name: "Wallpaper",
    description: "matugen colors",
    icon: "wallpapers",
    keywords: ["wallpaper", "theme", "colors", "matugen", "material"],
    singleInstance: true,
    floatSize: { width: 0.46, height: 0.72 },
    mount: async (container, context) =>
      (await import("./wallpapers")).mountWallpapers(container, context),
  },
  {
    id: "settings",
    name: "Settings",
    description: "Keys, motion, layout",
    icon: "settings",
    keywords: ["settings", "keys", "keybinds", "motion", "preferences"],
    singleInstance: true,
    floatSize: { width: 0.42, height: 0.75 },
    mount: async (container, context) =>
      (await import("./settings")).mountSettings(container, context),
  },
  {
    id: "keys",
    name: "Keys",
    description: "Cheat sheet (Alt+/)",
    icon: "keys",
    keywords: ["keys", "shortcuts", "cheat", "help"],
    singleInstance: true,
    floatSize: { width: 0.4, height: 0.72 },
    mount: async (container) => (await import("./keys")).mountKeys(container),
  },
];

export function findApp(id: string): AppDefinition | undefined {
  return apps.find((app) => app.id === id);
}
