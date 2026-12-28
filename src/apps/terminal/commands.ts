import type { DesktopApi } from "../../desktop/types";
import { escapeHtml, wait } from "../../shared/dom";
import {
  githubProfile,
  githubProfileRows,
  latestRelease,
  recentCommits,
  relativeTime,
  type RepositoryName,
} from "../../shared/github";
import { arcessaRows, demiarchRows, fetchCard, githubCard } from "./fetch-card";
import type { FileSystemNode, VirtualFileSystem } from "./filesystem";

// ─── Shell commands ──────────────────────────────────────────────────────────────────────────

export interface Shell {
  fs: VirtualFileSystem;
  cwd: string;
  history: string[];
  entryNumber: number;
  desktop: DesktopApi;
  startedAt: number;
  print(text: string, className?: string): void;
  printHtml(html: string): void;
  printNode(node: Node): void;
  clear(): void;
  close(): void;
  readSecret(prompt: string): Promise<string>;
}

export interface Command {
  name: string;
  summary: string;
  usage: string;
  hidden?: boolean;
  run(args: string[], shell: Shell, line: string): void | Promise<void>;
}

const span = (className: string, text: string) =>
  `<span class="${className}">${escapeHtml(text)}</span>`;

// ─── nushell-style output ────────────────────────────────────────────────────────────────────

/** A miette error report, the way nushell prints them. */
export function nuError(
  shell: Shell,
  line: string,
  options: {
    code: string;
    title: string;
    start: number;
    length: number;
    label: string;
    help?: string;
  },
): void {
  const entry = `[entry #${shell.entryNumber}:1:${options.start + 1}]`;
  const underline =
    " ".repeat(options.start) +
    "\u2500".repeat(Math.max(1, Math.floor((options.length - 1) / 2))) +
    "\u252c" +
    "\u2500".repeat(Math.max(0, Math.ceil((options.length - 1) / 2)));
  const pointer = " ".repeat(options.start + Math.max(1, Math.floor((options.length - 1) / 2)));
  const html = [
    `${span("nu-error-title", "Error:")} ${span("nu-error-code", options.code)}`,
    "",
    `  ${span("nu-error-title", "\u00d7")} ${escapeHtml(options.title)}`,
    `   \u256d\u2500${escapeHtml(entry)}`,
    ` ${span("nu-dim", "1")} \u2502 ${escapeHtml(line)}`,
    `   \u00b7 ${span("nu-error-mark", underline)}`,
    `   \u00b7 ${span("nu-error-mark", `${pointer}\u2570\u2500\u2500 ${options.label}`)}`,
    "   \u2570\u2500\u2500\u2500\u2500",
    options.help ? `  ${span("nu-help", "help:")} ${escapeHtml(options.help)}` : "",
  ].filter((row, index, all) => row !== "" || index === 1 || index < all.length - 1);
  shell.printHtml(html.join("\n"));
}

function argumentPosition(line: string, argument: string): number {
  const index = line.indexOf(argument, line.indexOf(" ") + 1);
  return index < 0 ? 0 : index;
}

/** nushell's rounded table. */
export function nuTable(headers: string[], rows: string[][], styles: string[] = []): string {
  const widths = headers.map(
    (header, column) =>
      Math.max(header.length, ...rows.map((row) => (row[column] ?? "").length)) + 2,
  );
  const border = (left: string, middle: string, right: string) =>
    span(
      "nu-border",
      left + widths.map((width) => "\u2500".repeat(width)).join(middle) + right,
    );
  const center = (text: string, width: number) => {
    const space = width - text.length;
    return " ".repeat(Math.floor(space / 2)) + text + " ".repeat(Math.ceil(space / 2));
  };
  const bar = span("nu-border", "\u2502");
  const headerRow =
    bar +
    headers
      .map((header, column) => span("nu-header", center(header, widths[column] ?? 0)))
      .join(bar) +
    bar;
  const bodyRows = rows.map(
    (row) =>
      bar +
      row
        .map((cell, column) => {
          const width = widths[column] ?? 0;
          const padded = column === 0 ? center(cell, width) : ` ${cell}`.padEnd(width);
          const style = column === 0 ? "nu-index" : (styles[column] ?? "");
          return style ? span(style, padded) : escapeHtml(padded);
        })
        .join(bar) +
      bar,
  );
  return [
    border("\u256d", "\u252c", "\u256e"),
    headerRow,
    border("\u251c", "\u253c", "\u2524"),
    ...bodyRows,
    border("\u2570", "\u2534", "\u256f"),
  ].join("\n");
}

export function fileSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  const units = ["kB", "MB", "GB"];
  let value = bytes / 1000;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

function nodeSize(node: FileSystemNode): number {
  return node.kind === "dir" ? 4096 : node.size;
}

// ─── Commands ────────────────────────────────────────────────────────────────────────────────

const commandList: Command[] = [];
const define = (command: Command) => commandList.push(command);

define({
  name: "help",
  summary: "list the commands",
  usage: "help [command]",
  run(args, shell) {
    const name = args[0];
    if (name) {
      const command = commands.get(name);
      shell.print(
        command ? `${command.usage}\n  ${command.summary}` : `help: no command ${name}`,
      );
      return;
    }
    const visible = commandList.filter((command) => !command.hidden);
    shell.printHtml(
      nuTable(
        ["#", "name", "description"],
        visible.map((command, index) => [String(index), command.name, command.summary]),
        ["", "nu-command", ""],
      ),
    );
    shell.print("Tab completes commands and paths. Up and Down walk the history.", "nu-dim");
  },
});

define({
  name: "ls",
  summary: "list a directory as a table",
  usage: "ls [-a] [path]",
  run(args, shell, line) {
    const all = args.includes("-a") || args.includes("--all");
    const target = args.find((argument) => !argument.startsWith("-")) ?? ".";
    const path = shell.fs.resolve(shell.cwd, target);
    const node = shell.fs.lookup(path);
    if (!node) {
      nuError(shell, line, {
        code: "nu::shell::directory_not_found",
        title: "Directory not found",
        start: argumentPosition(line, target),
        length: target.length,
        label: "directory not found",
      });
      return;
    }
    const entries =
      node.kind === "dir"
        ? [...node.children.values()].filter((child) => all || !child.name.startsWith("."))
        : [node];
    entries.sort((first, second) => first.name.localeCompare(second.name));
    if (entries.length === 0) {
      shell.print(
        "\u256d\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500" +
          "\u2500\u2500\u256e\n\u2502 empty list \u2502\n\u2570\u2500\u2500\u2500\u2500" +
          "\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u256f",
        "nu-border",
      );
      return;
    }
    const rows = entries.map((entry, index) => [
      String(index),
      entry.kind === "dir" ? entry.name : entry.name,
      entry.kind,
      fileSize(nodeSize(entry)),
      relativeTime(entry.modified.toISOString()),
    ]);
    const table = nuTable(["#", "name", "type", "size", "modified"], rows, [
      "",
      "",
      "",
      "nu-size",
      "nu-dim",
    ]);
    // Directories in the name column take the primary color, like LS_COLORS.
    let html = table;
    for (const entry of entries) {
      if (entry.kind !== "dir") continue;
      html = html.replace(` ${escapeHtml(entry.name)} `, ` ${span("nu-dir", entry.name)} `);
    }
    shell.printHtml(html);
  },
});

define({
  name: "cd",
  summary: "change directory",
  usage: "cd [path]",
  run(args, shell, line) {
    const target = args[0] ?? "~";
    const path = shell.fs.resolve(shell.cwd, target === "-" ? "~" : target);
    const node = shell.fs.lookup(path);
    if (!node || node.kind !== "dir") {
      nuError(shell, line, {
        code: node ? "nu::shell::not_a_directory" : "nu::shell::directory_not_found",
        title: node ? "Not a directory" : "Directory not found",
        start: argumentPosition(line, target),
        length: target.length,
        label: node ? "is a file" : "directory not found",
        help: node ? undefined : `${target} does not exist`,
      });
      return;
    }
    shell.cwd = path;
  },
});

define({
  name: "pwd",
  summary: "print the current directory",
  usage: "pwd",
  run: (_args, shell) => shell.print(shell.cwd),
});

async function showFile(args: string[], shell: Shell, line: string, verb: string) {
  const target = args[0];
  if (!target) {
    shell.print(`usage: ${verb} <file>`);
    return;
  }
  const node = shell.fs.lookup(shell.fs.resolve(shell.cwd, target));
  if (!node || node.kind === "dir") {
    nuError(shell, line, {
      code: node ? "nu::shell::is_directory" : "nu::shell::file_not_found",
      title: node ? "Is a directory" : "File not found",
      start: argumentPosition(line, target),
      length: target.length,
      label: node ? "is a directory" : "file not found",
    });
    return;
  }
  if (node.binary) {
    shell.print(`${node.name}: binary file (${fileSize(node.size)}), not shown`, "nu-dim");
    return;
  }
  if (node.remote && node.size > 200_000) {
    shell.print(`${node.name} is ${fileSize(node.size)}; read it on GitHub: ${node.remote}`);
    return;
  }
  try {
    const text = await shell.fs.read(node);
    shell.print(text.replace(/\n$/, ""));
  } catch {
    shell.print(
      `${verb}: couldn't fetch ${node.name} from GitHub (offline?)`,
      "nu-error-title",
    );
  }
}

define({
  name: "cat",
  summary: "print a file",
  usage: "cat <file>",
  run: (args, shell, line) => showFile(args, shell, line, "cat"),
});

define({
  name: "open",
  summary: "open a file, or an app by name",
  usage: "open <file | app>",
  run(args, shell, line) {
    const target = args[0] ?? "";
    const apps = [
      "about",
      "arcessa",
      "demiarch",
      "software",
      "games",
      "plugins",
      "settings",
      "wallpapers",
      "keys",
      "terminal",
    ];
    if (apps.includes(target.toLowerCase())) {
      shell.desktop.openApp(target.toLowerCase());
      return;
    }
    return showFile(args, shell, line, "open");
  },
});

define({
  name: "tree",
  summary: "show a directory tree",
  usage: "tree [path]",
  run(args, shell) {
    const path = shell.fs.resolve(shell.cwd, args[0] ?? ".");
    const node = shell.fs.lookup(path);
    if (!node || node.kind !== "dir") {
      shell.print(`tree: ${args[0] ?? "."}: not a directory`);
      return;
    }
    const output: string[] = [span("nu-dir", shell.fs.display(path))];
    let count = 0;
    const walk = (directory: FileSystemNode, prefix: string, depth: number) => {
      if (directory.kind !== "dir" || depth > 2) return;
      const children = [...directory.children.values()]
        .filter((child) => !child.name.startsWith("."))
        .sort((first, second) => first.name.localeCompare(second.name));
      children.forEach((child, index) => {
        if (count > 200) return;
        count += 1;
        const last = index === children.length - 1;
        const name = child.kind === "dir" ? span("nu-dir", child.name) : escapeHtml(child.name);
        output.push(`${prefix}${last ? "\u2514\u2500\u2500 " : "\u251c\u2500\u2500 "}${name}`);
        walk(child, prefix + (last ? "    " : "\u2502   "), depth + 1);
      });
    };
    walk(node, "", 0);
    if (count > 200) output.push(span("nu-dim", "\u2026 (cut at 200 entries)"));
    shell.printHtml(output.join("\n"));
  },
});

define({
  name: "clear",
  summary: "clear the screen (Ctrl+L)",
  usage: "clear",
  run: (_args, shell) => shell.clear(),
});

define({
  name: "echo",
  summary: "print text",
  usage: "echo <text>",
  run: (args, shell) => shell.print(args.join(" ")),
});

define({
  name: "whoami",
  summary: "print the user",
  usage: "whoami",
  run: (_args, shell) => shell.print("psy"),
});

define({
  name: "hostname",
  summary: "print the host name",
  usage: "hostname",
  run: (_args, shell) => shell.print("berition"),
});

define({
  name: "uname",
  summary: "print system information",
  usage: "uname [-a]",
  run(args, shell) {
    shell.print(
      args.includes("-a")
        ? "Linux berition 7.3.8-arch1-1 x86_64 GNU/Linux (well, a browser tab)"
        : "Linux",
    );
  },
});

define({
  name: "date",
  summary: "print the date",
  usage: "date",
  run: (_args, shell) => shell.print(new Date().toString()),
});

define({
  name: "uptime",
  summary: "how long this session has run",
  usage: "uptime",
  run(_args, shell) {
    const minutes = Math.floor((Date.now() - shell.startedAt) / 60000);
    shell.print(`up ${minutes} min, 1 user, load average: 0.04, 0.02, 0.00`);
  },
});

define({
  name: "history",
  summary: "show the command history",
  usage: "history",
  run(_args, shell) {
    shell.printHtml(
      nuTable(
        ["#", "command"],
        shell.history.map((entry, index) => [String(index), entry]),
      ),
    );
  },
});

define({
  name: "man",
  summary: "read a manual page",
  usage: "man <command | demiarch | arcessa>",
  run(args, shell) {
    const topic = args[0];
    if (!topic) {
      shell.print("What manual page do you want?\nFor example, try 'man demiarch'.");
      return;
    }
    const pages: Record<string, string> = {
      demiarch: `DEMIARCH(1)                     demiArch Manual                     DEMIARCH(1)

NAME
       demiarch - a semi-declarative Arch Linux setup, built to feel like Nix

SYNOPSIS
       demiarch update | converge | install <name> | --help

DESCRIPTION
       demiArch is an Arch Linux installer and toolbox. Flash a USB stick once,
       answer a few plain questions, and get a complete system that you can
       keep current without flashing a new stick.

       update    bring demiArch, the system and the desktop settings up to date
       converge  make this machine match its toolbox; a second run changes nothing
       install   add a demiArch module or an Arch package

BASE SYSTEM
       btrfs over one or more whole disks with snapshot-ready subvolumes, a 1 GiB
       EFI partition, zram swap and the Limine bootloader. Standard or tiling
       desktops on Hyprland; colors from the wallpaper through matugen.

SEE ALSO
       https://github.com/berition/demiArch, https://psyberition.dev/demiarch/`,
      arcessa: `ARCESSA(7)                   Arcessa Launcher                    ARCESSA(7)

NAME
       arcessa - an Android launcher built around search

DESCRIPTION
       Recent apps and contacts stack from the bottom of the screen, the app
       drawer starts at A, and one search bar is always within reach. Type a few
       letters and go: to an app, a person, or a search in your browser,
       YouTube, Maps or Spotify.

       Free and open source (GPL-3.0). Kotlin and Jetpack Compose (Material 3),
       Android 8.0 or newer, about 1.5 MB installed.

SEE ALSO
       https://github.com/berition/arcessa-launcher`,
    };
    const page = pages[topic.toLowerCase()];
    if (page) {
      shell.print(page);
      return;
    }
    const command = commands.get(topic);
    if (command) {
      shell.print(
        `${topic.toUpperCase()}(1)\n\nNAME\n       ${topic} - ${command.summary}` +
          `\n\nSYNOPSIS\n       ${command.usage}`,
      );
      return;
    }
    shell.print(`No manual entry for ${topic}`);
  },
});

define({
  name: "demiarch-fetch",
  summary: "the demiArch system card",
  usage: "demiarch-fetch",
  run(_args, shell) {
    const minutes = Math.max(1, Math.round((Date.now() - shell.startedAt) / 60000));
    shell.printNode(
      fetchCard({
        logo: "demiarch",
        host: "demiarch",
        rows: [
          ...demiarchRows,
          ["Uptime", `${minutes} min${minutes === 1 ? "" : "s"} (this tab)`],
          ["Display", `${screen.width}x${screen.height}`],
        ],
      }),
    );
  },
});

define({
  name: "arcessa-fetch",
  summary: "the Arcessa Launcher card",
  usage: "arcessa-fetch",
  async run(_args, shell) {
    const { value, live } = await latestRelease("arcessa-launcher");
    shell.printNode(
      fetchCard({
        logo: "arcessa",
        host: "arcessa",
        rows: [
          ...arcessaRows,
          ["Latest", `${value.tag} (${value.count} releases)${live ? "" : "*"}`],
        ],
      }),
    );
  },
});

define({
  name: "github-fetch",
  summary: "my GitHub profile and repository card",
  usage: "github-fetch",
  async run(_args, shell) {
    const { value, live } = await githubProfile();
    shell.printNode(githubCard(githubProfileRows(value, live)));
  },
});

define({
  name: "fastfetch",
  summary: "alias for demiarch-fetch",
  usage: "fastfetch",
  hidden: true,
  run: (args, shell, line) => commands.get("demiarch-fetch")?.run(args, shell, line),
});
define({
  name: "neofetch",
  summary: "alias for demiarch-fetch",
  usage: "neofetch",
  hidden: true,
  run: (args, shell, line) => commands.get("demiarch-fetch")?.run(args, shell, line),
});

define({
  name: "git",
  summary: "git log and git status for the two repositories",
  usage: "git log [--oneline] | git status",
  async run(args, shell) {
    const repository: RepositoryName | null = shell.fs.repositoryAt(shell.cwd);
    if (!repository) {
      shell.print("fatal: not a git repository (or any of the parent directories): .git");
      shell.print("try: cd ~/projects/demiArch", "nu-dim");
      return;
    }
    const subcommand = args[0];
    if (subcommand === "status") {
      shell.print(
        "On branch main\nYour branch is up to date with 'origin/main'.\n\n" +
          "nothing to commit, working tree clean",
      );
      return;
    }
    if (subcommand === "remote") {
      shell.print(
        `origin  https://github.com/berition/${repository}.git (fetch)\n` +
          `origin  https://github.com/berition/${repository}.git (push)`,
      );
      return;
    }
    if (subcommand !== "log") {
      shell.print(
        `git: '${subcommand ?? ""}' is not available here. Try git log or git status.`,
      );
      return;
    }
    shell.print(`fetching github.com/berition/${repository}\u2026`, "nu-dim");
    const { value: commits, live } = await recentCommits(repository);
    const oneLine = args.includes("--oneline");
    const output = commits.slice(0, oneLine ? 12 : 6).map((commit, index) => {
      const decoration =
        index === 0
          ? ` (${span("git-head", "HEAD -> ")}${span("git-branch", "main")}, ` +
            `${span("git-remote", "origin/main")})`
          : "";
      if (oneLine)
        return `${span("git-sha", commit.sha)}${decoration} ${escapeHtml(commit.message)}`;
      return [
        `${span("git-sha", `commit ${commit.sha}`)}${decoration}`,
        `Author: ${escapeHtml(commit.author)}`,
        `Date:   ${escapeHtml(gitDate(commit.date))}`,
        "",
        `    ${escapeHtml(commit.message)}`,
        "",
      ].join("\n");
    });
    shell.printHtml(output.join("\n"));
    if (!live)
      shell.print(
        "(GitHub didn't answer, so these are from the build-time snapshot)",
        "nu-dim",
      );
  },
});

define({
  name: "hyprctl",
  summary: "talk to the compositor (clients, version, dispatch, plugin list)",
  usage: "hyprctl clients | version | plugin list | dispatch workspace <n>",
  run(args, shell, line) {
    const subcommand = args[0];
    if (subcommand === "version") {
      shell.print(
        "Hyprland 0.57.2 built from branch v0.57.2 at commit " +
          "11cbc6c577b84ffb1edf4df3fc5b6128c3ae6947" +
          "\n(this one is a browser re-creation of demiArch's setup)",
      );
    } else if (subcommand === "clients") {
      const text = shell.desktop
        .listWindows()
        .map(
          (window) =>
            `Window ${window.id.toString(16)} -> ${window.title}:\n` +
            `\tat: ${Math.round(window.rect.x)},${Math.round(window.rect.y)}\n` +
            `\tsize: ${Math.round(window.rect.width)},${Math.round(window.rect.height)}\n` +
            `\tworkspace: ${window.workspace} (${window.workspace})\n` +
            `\tfloating: ${window.floating ? 1 : 0}\n\tclass: ${window.appId}\n`,
        )
        .join("\n");
      shell.print(text || "no windows");
    } else if (subcommand === "plugin" && args[1] === "list") {
      const names = ["borders-plus-plus", "hyprfocus", "hyprbars", "dynamic-cursors"];
      shell.print(
        names
          .map(
            (name) =>
              `Plugin ${name}:\n\tloaded: ${shell.desktop.pluginEnabled(name) ? "yes" : "no"}`,
          )
          .join("\n"),
      );
    } else if (subcommand === "dispatch") {
      const rest = line.slice(line.indexOf("dispatch") + 8);
      const workspace = Number(/workspace\D*(\d)/.exec(rest)?.[1]);
      if (workspace >= 1 && workspace <= 5) {
        shell.desktop.switchWorkspace(workspace);
        shell.print("ok");
      } else if (/exec|exec_cmd/.test(rest) && /ghostty/.test(rest)) {
        shell.desktop.openApp("terminal");
        shell.print("ok");
      } else {
        shell.print("try: hyprctl dispatch workspace 2");
      }
    } else {
      shell.print(`usage: ${this.usage}`);
    }
  },
});

define({
  name: "demiarch",
  summary: "demiArch's own tool (update, converge, --help)",
  usage: "demiarch update | converge | --help",
  async run(args, shell) {
    const subcommand = args[0] ?? "--help";
    if (subcommand === "update") {
      const { value } = await latestRelease("demiArch");
      const steps = [
        `:: demiArch ${value.tag} is the newest release`,
        ":: checking the pinned release tarball against its SHA-256... ok",
        ":: synchronizing package databases... ok",
        ":: converging this machine with its toolbox",
        "   desktop files: all match, nothing to change",
        "   hyprland plugins: stamps match Hyprland 0.57.2, nothing to build",
        ":: there is nothing to do",
      ];
      for (const step of steps) {
        shell.print(step, step.startsWith("::") ? "nu-command" : "");
        await wait(160);
      }
    } else if (subcommand === "converge") {
      shell.print("converge: every file already matches; a second run changes nothing.");
    } else {
      shell.print(
        "usage: demiarch <command>\n\n  update    bring demiArch, the system and the " +
          "desktop up to date\n  converge  make this machine match its toolbox\n  install   " +
          "add a module or package\n\nman demiarch for more.",
      );
    }
  },
});

define({
  name: "plugins.sh",
  summary: "demiArch's Hyprland plugins (status, or open the manager)",
  usage: "plugins.sh [status]",
  run(args, shell) {
    if (args[0] === "status") {
      const names = ["borders-plus-plus", "hyprfocus", "hyprbars", "dynamic-cursors"];
      shell.printHtml(
        nuTable(
          ["#", "plugin", "loaded"],
          names.map((name, index) => [
            String(index),
            name,
            shell.desktop.pluginEnabled(name) ? "yes" : "no",
          ]),
        ),
      );
      return;
    }
    shell.desktop.openApp("plugins");
  },
});

for (const [name, app] of [
  ["about", "about"],
  ["contact", "contact"],
  ["arcessa", "arcessa"],
  ["software", "software"],
  ["games", "software"],
  ["settings", "settings"],
  ["wallpaper", "wallpapers"],
] as const) {
  define({
    name,
    summary: `open ${app}`,
    usage: name,
    hidden: true,
    run: (_args, shell) => shell.desktop.openApp(app),
  });
}

define({
  name: "exit",
  summary: "close this terminal",
  usage: "exit",
  run: (_args, shell) => shell.close(),
});

// ─── Easter eggs ─────────────────────────────────────────────────────────────────────────────

define({
  name: "sudo",
  summary: "ask nicely",
  usage: "sudo <command>",
  async run(args, shell) {
    if (args.join(" ").replace(/\s+/g, " ").startsWith("rm -rf /")) {
      const doomed = ["/boot", "/etc", "/home/psy/projects", "/usr", "/var", "/"];
      for (const path of doomed) {
        shell.print(`removed directory '${path}'`, "nu-error-title");
        await wait(240);
      }
      await wait(500);
      shell.print("...just kidding. / is btrfs with snapshots, and this is a website anyway.");
      return;
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await shell.readSecret("[sudo] password for psy: ");
      await wait(600);
      if (attempt < 2) shell.print("Sorry, try again.");
    }
    shell.print("sudo: 3 incorrect password attempts");
    shell.print("(there is no root here. it's a website.)", "nu-dim");
  },
});

define({
  name: "rm",
  summary: "remove files",
  usage: "rm <path>",
  hidden: true,
  run: (_args, shell) => shell.print("rm: read-only file system (it's a website)"),
});

for (const editor of ["vim", "nvim", "vi"]) {
  define({
    name: editor,
    summary: "Neovim",
    usage: editor,
    hidden: true,
    run: (_args, shell) =>
      shell.print(
        "Neovim doesn't run in a browser tab. Yet.\n" +
          "Good news though: you already know how to quit this one.",
      ),
  });
}

define({
  name: "cowsay",
  summary: "a cow says something",
  usage: "cowsay <text>",
  hidden: true,
  run(args, shell) {
    const text = args.join(" ") || "build --dont-settle";
    shell.print(
      ` ${"_".repeat(text.length + 2)}\n< ${text} >\n ${"-".repeat(text.length + 2)}` +
        "\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\" +
        "\n                ||----w |\n                ||     ||",
    );
  },
});

define({
  name: "sl",
  summary: "steam locomotive",
  usage: "sl",
  hidden: true,
  async run(_args, shell) {
    const train = [
      "      ====        ________                ___________ ",
      "  _D _|  |_______/        \\__I_I_____===__|_________| ",
      "   |(_)---  |   H\\________/ |   |        =|___ ___|  ",
      "   /     |  |   H  |  |     |   |         ||_| |_||  ",
      "  |      |  |   H  |__--------------------| [___] |  ",
      "  | ________|___H__/__|_____/[][]~\\_______|       |  ",
      "  |/ |   |-----------I_____I [][] []  D   |=======|__",
      "__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__",
      " |/-=|___|=    ||    ||    ||    |_____/~\\___/        ",
      "  \\_/      \\O=====O=====O=====O_/      \\_/            ",
    ];
    const holder = document.createElement("pre");
    holder.className = "terminal-sl";
    shell.printNode(holder);
    const width = 90;
    for (let offset = width; offset > -train[0]!.length; offset -= 3) {
      holder.textContent = train
        .map((row) => (offset >= 0 ? " ".repeat(offset) + row : row.slice(-offset)))
        .map((row) => row.slice(0, width))
        .join("\n");
      await wait(40);
    }
    holder.remove();
  },
});

export const commands = new Map(commandList.map((command) => [command.name, command]));

/** Splits a line into words, keeping quoted strings together. */
export function parseLine(line: string): string[] {
  const words: string[] = [];
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  for (const match of line.matchAll(pattern))
    words.push(match[1] ?? match[2] ?? match[3] ?? "");
  return words;
}

function gitDate(iso: string): string {
  const parts = new Date(iso).toString().split(" ");
  const [weekday, month, day, year, time, zone] = parts;
  const offset = (zone ?? "").replace("GMT", "");
  return `${weekday} ${month} ${day} ${time} ${year} ${offset}`;
}
