import arcessaTree from "../../data/trees/trees-arcessa-launcher.txt?raw";
import demiarchTree from "../../data/trees/trees-demiArch.txt?raw";
import ghosttyConfig from "../../data/configs/ghostty.conf?raw";
import lyConfig from "../../data/configs/ly-config.ini?raw";
import matugenConfig from "../../data/configs/matugen-config.toml?raw";
import pluginsLua from "../../data/configs/plugins.lua?raw";
import pluginsManifest from "../../data/configs/plugins.manifest?raw";
import rofiTheme from "../../data/configs/rofi-theme.rasi?raw";
import rulesLua from "../../data/configs/rules.lua?raw";
import standardMode from "../../data/configs/standard-mode.lua?raw";
import tilingMode from "../../data/configs/tiling-mode.lua?raw";
import visualsLua from "../../data/configs/visuals.lua?raw";
import waybarConfig from "../../data/configs/waybar-tiling.jsonc?raw";
import waybarStyle from "../../data/configs/waybar-style.css?raw";

// ─── Virtual file system ─────────────────────────────────────────────────────────────────────
// ~/projects holds the real file trees of the two public repositories (taken from the GitHub
// API at build time); their files are read live from raw.githubusercontent.com when opened.
// ~/.config holds demiArch's real config files.

export interface FileNode {
  kind: "file";
  name: string;
  size: number;
  modified: Date;
  content?: string;
  remote?: string;
  binary?: boolean;
}

export interface DirectoryNode {
  kind: "dir";
  name: string;
  modified: Date;
  children: Map<string, FileSystemNode>;
}

export type FileSystemNode = FileNode | DirectoryNode;

const homePath = "/home/psy";
const builtOn = new Date("2026-12-16T20:00:00-08:00");

function directory(name: string): DirectoryNode {
  return { kind: "dir", name, modified: builtOn, children: new Map() };
}

function textFile(name: string, content: string): FileNode {
  return {
    kind: "file",
    name,
    size: new TextEncoder().encode(content).length,
    modified: builtOn,
    content,
  };
}

const readme = `# Welcome to psyberition.dev

This is a small copy of demiArch, my Arch-based Linux distro, running in your browser.
The windows tile like Hyprland, the colors come from the wallpaper like matugen, and this
terminal is nushell-shaped.

Try:
  demiarch-fetch        the system card from my GitHub profile
  arcessa-fetch         the same for Arcessa Launcher
  ls projects           my software: the public repositories, with their real
                        file trees, plus an overview of everything
  cd projects/demiArch  then: git log, cat README.md
  man demiarch          what the distro is
  help                  everything else

Keys: Alt+Enter terminal, Alt+D apps, Alt+Q close, Alt+Shift+1..5 workspaces, Alt+/ all keys.
`;

const about = `PSYberition: developer of Linux systems, Android apps, and custom tools.

I'd rather build the app I want than settle for the current meta. I manage my own
Arch-based Linux distro, my own Android launcher, and when the software I want doesn't exist,
I create it myself.

  - Build it myself. When the tool I want doesn't exist, or what's out there doesn't fit,
    I write my own.
  - Own the whole stack. My own Arch-based Linux distro, my own Android launcher,
    and whatever else I need.
  - Care about the details. Tests, CI and a documented release process on the projects I
    ship.

Languages: Kotlin, Shell, GDScript, Lua, JavaScript
`;

const contact = `GitHub   https://github.com/berition
Email    dev@berition.com

Questions, feedback or collaboration: open an issue on the relevant repository, or email me.
`;

const softwareReadme = `# software

When the software I want doesn't exist, I create it myself.

  demiArch          my own Arch-based Linux distro (projects/demiArch)
  Arcessa Launcher  my own Android launcher (projects/arcessa-launcher)
  Steam Launch Commander
                    a standalone Steam launch wrapper, CLI, and optional settings panel
                    for Linux
  Berition Bench    pre-launch service for testing software on real hardware instead of VMs
                    Founding pilot opens soon. https://bench.berition.com/
  more software     additional software is in development
`;

const osRelease = `NAME="demiArch"
PRETTY_NAME="demiArch"
ID=demiarch
ID_LIKE=arch
BUILD_ID=rolling
HOME_URL="https://github.com/berition/demiArch"
`;

export class VirtualFileSystem {
  readonly root = directory("");
  readonly home = homePath;
  private readonly remoteCache = new Map<string, Promise<string>>();

  constructor() {
    const home = this.makeDirectories(homePath);
    home.children.set("README.md", textFile("README.md", readme));
    home.children.set("about.txt", textFile("about.txt", about));
    home.children.set("contact.txt", textFile("contact.txt", contact));
    const projects = this.makeDirectories(`${homePath}/projects`);
    this.addTree(projects, "demiArch", demiarchTree);
    this.addTree(projects, "arcessa-launcher", arcessaTree);
    this.makeDirectories(`${homePath}/projects/software`).children.set(
      "README.md",
      textFile("README.md", softwareReadme),
    );

    const configs: [string, string, string][] = [
      ["hypr", "visuals.lua", visualsLua],
      ["hypr", "plugins.lua", pluginsLua],
      ["hypr", "plugins.manifest", pluginsManifest],
      ["hypr", "rules.lua", rulesLua],
      ["hypr", "tiling-mode.lua", tilingMode],
      ["hypr", "standard-mode.lua", standardMode],
      ["waybar", "config.jsonc", waybarConfig],
      ["waybar", "style.css", waybarStyle],
      ["rofi", "theme.rasi", rofiTheme],
      ["ghostty", "config", ghosttyConfig],
      ["matugen", "config.toml", matugenConfig],
    ];
    for (const [folder, name, content] of configs) {
      this.makeDirectories(`${homePath}/.config/${folder}`).children.set(
        name,
        textFile(name, content),
      );
    }
    const wallpapers = this.makeDirectories(`${homePath}/Pictures/wallpapers`);
    wallpapers.children.set("demiarch-default.jpg", {
      kind: "file",
      name: "demiarch-default.jpg",
      size: 1_180_000,
      modified: builtOn,
      binary: true,
    });
    const etc = this.makeDirectories("/etc");
    etc.children.set("os-release", textFile("os-release", osRelease));
    etc.children.set("hostname", textFile("hostname", "berition\n"));
    this.makeDirectories("/etc/ly").children.set(
      "config.ini",
      textFile("config.ini", lyConfig),
    );
    for (const folder of ["/boot", "/tmp", "/usr/bin", "/var/log", "/.snapshots"]) {
      this.makeDirectories(folder);
    }
  }

  private makeDirectories(path: string): DirectoryNode {
    let current = this.root;
    for (const part of path.split("/").filter(Boolean)) {
      let next = current.children.get(part);
      if (!next || next.kind !== "dir") {
        next = directory(part);
        current.children.set(part, next);
      }
      current = next;
    }
    return current;
  }

  private addTree(parent: DirectoryNode, repository: string, listing: string): void {
    const repositoryRoot = directory(repository);
    parent.children.set(repository, repositoryRoot);
    const rawRoot = `https://raw.githubusercontent.com/berition/${repository}/main/`;
    for (const line of listing.split("\n")) {
      if (!line.trim()) continue;
      if (line.endsWith("/")) {
        this.ensureUnder(repositoryRoot, line.slice(0, -1));
        continue;
      }
      const spaceIndex = line.lastIndexOf(" ");
      const path = line.slice(0, spaceIndex);
      const size = Number(line.slice(spaceIndex + 1)) || 0;
      const slash = path.lastIndexOf("/");
      const folder =
        slash >= 0 ? this.ensureUnder(repositoryRoot, path.slice(0, slash)) : repositoryRoot;
      const name = path.slice(slash + 1);
      folder.children.set(name, {
        kind: "file",
        name,
        size,
        modified: builtOn,
        remote: rawRoot + path,
        binary: /\.(png|jpg|jpeg|webp|gif|ico|jar|apk|keystore|ttf|otf|woff2?)$/i.test(name),
      });
    }
  }

  private ensureUnder(base: DirectoryNode, path: string): DirectoryNode {
    let current = base;
    for (const part of path.split("/").filter(Boolean)) {
      let next = current.children.get(part);
      if (!next || next.kind !== "dir") {
        next = directory(part);
        current.children.set(part, next);
      }
      current = next;
    }
    return current;
  }

  /** Turns a path typed at the prompt into an absolute, normalized path. */
  resolve(cwd: string, input: string): string {
    let path = input.trim() || "~";
    if (path === "~" || path.startsWith("~/")) path = homePath + path.slice(1);
    const parts = (path.startsWith("/") ? path : `${cwd}/${path}`).split("/");
    const stack: string[] = [];
    for (const part of parts) {
      if (!part || part === ".") continue;
      if (part === "..") stack.pop();
      else stack.push(part);
    }
    return `/${stack.join("/")}`;
  }

  lookup(path: string): FileSystemNode | null {
    let current: FileSystemNode = this.root;
    for (const part of path.split("/").filter(Boolean)) {
      if (current.kind !== "dir") return null;
      const next: FileSystemNode | undefined = current.children.get(part);
      if (!next) return null;
      current = next;
    }
    return current;
  }

  display(path: string): string {
    if (path === homePath) return "~";
    if (path.startsWith(`${homePath}/`)) return `~${path.slice(homePath.length)}`;
    return path;
  }

  /** The repository a path is inside, if any (for git). */
  repositoryAt(path: string): "demiArch" | "arcessa-launcher" | null {
    const projects = `${homePath}/projects/`;
    if (!path.startsWith(projects)) return null;
    const name = path.slice(projects.length).split("/")[0];
    return name === "demiArch" || name === "arcessa-launcher" ? name : null;
  }

  async read(file: FileNode): Promise<string> {
    if (file.content !== undefined) return file.content;
    if (!file.remote) return "";
    let pending = this.remoteCache.get(file.remote);
    if (!pending) {
      pending = fetch(file.remote).then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.text();
      });
      this.remoteCache.set(file.remote, pending);
      pending.catch(() => this.remoteCache.delete(file.remote ?? ""));
    }
    return pending;
  }

  /** Path completions for the word under the cursor. */
  complete(cwd: string, partial: string, directoriesOnly: boolean): string[] {
    const slash = partial.lastIndexOf("/");
    const folderPart = slash >= 0 ? partial.slice(0, slash + 1) : "";
    const namePart = slash >= 0 ? partial.slice(slash + 1) : partial;
    const folder = this.lookup(this.resolve(cwd, folderPart || "."));
    if (!folder || folder.kind !== "dir") return [];
    return [...folder.children.values()]
      .filter((child) => child.name.startsWith(namePart))
      .filter((child) => !directoriesOnly || child.kind === "dir")
      .filter((child) => namePart.startsWith(".") || !child.name.startsWith("."))
      .map((child) => folderPart + child.name + (child.kind === "dir" ? "/" : ""))
      .sort();
  }
}
