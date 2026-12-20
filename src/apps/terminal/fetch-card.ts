import arcessaLogo from "../../data/logos/arcessa-logo.txt?raw";
import arcessaRoles from "../../data/logos/arcessa-roles.txt?raw";
import demiarchLogo from "../../data/logos/demiarch-logo.txt?raw";
import demiarchRoles from "../../data/logos/demiarch-roles.txt?raw";
import { element } from "../../shared/dom";
import { reducedMotion } from "../../shared/motion";

// ─── Fetch cards ─────────────────────────────────────────────────────────────────────────────
// The same rows and braille logos as the demiarch-fetch and arcessa-fetch cards on PSY's
// GitHub profile (github-pitch/suite-mock/build-suite.py). Braille is drawn as dots on a fixed
// grid, like the cards, so the logo never depends on which font has braille glyphs.
// Roles: "R" cells take the primary color, "T" cells the tertiary.

export const demiarchRows: [string, string][] = [
  ["OS", "demiArch (Arch-based)"],
  ["WM", "Hyprland"],
  ["Terminal", "Ghostty"],
  ["Shell", "nushell"],
  ["Editor", "Neovim"],
  ["Keyboard", "Corne (ZMK)"],
  ["Engine", "Godot 4"],
  ["Langs", "Kotlin, Shell, GDScript, Lua, JavaScript"],
];

export const arcessaRows: [string, string][] = [
  ["App", "Arcessa Launcher"],
  ["Platform", "Android 8.0+"],
  ["Language", "Kotlin"],
  ["UI", "Jetpack Compose (Material 3)"],
  ["Size", "about 1.5 MB"],
  ["License", "GPL-3.0 (free and open source)"],
  ["Builds", "github / play / fdroid"],
];

const brailleDots: [number, number, number][] = [
  [0, 0, 0x01],
  [0, 1, 0x02],
  [0, 2, 0x04],
  [1, 0, 0x08],
  [1, 1, 0x10],
  [1, 2, 0x20],
  [0, 3, 0x40],
  [1, 3, 0x80],
];

function lines(text: string): string[] {
  return text.replace(/\n+$/, "").split("\n");
}

/** One SVG, two paths of dots (ring and thumb), one unit per braille cell column. */
export function brailleLogo(logoText: string, rolesText: string): SVGSVGElement {
  const logo = lines(logoText);
  const roles = lines(rolesText);
  const columns = Math.max(...logo.map((line) => [...line].length));
  const cellWidth = 1;
  const cellHeight = 2;
  const radius = (cellWidth / 2) * 0.34;
  const paths = { R: [] as string[], T: [] as string[] };
  logo.forEach((line, row) => {
    const roleLine = roles[row] ?? "";
    [...line].forEach((character, column) => {
      const bits = (character.codePointAt(0) ?? 0) - 0x2800;
      if (bits <= 0 || bits > 0xff) return;
      const role = roleLine[column] === "T" ? "T" : "R";
      for (const [dotColumn, dotRow, bit] of brailleDots) {
        if (!(bits & bit)) continue;
        const centerX = (column * 2 + dotColumn + 0.5) * (cellWidth / 2);
        const centerY = (row * 4 + dotRow + 0.5) * (cellHeight / 4);
        paths[role].push(
          `M${(centerX - radius).toFixed(3)} ${centerY.toFixed(3)}` +
            `a${radius.toFixed(3)} ${radius.toFixed(3)} 0 1 0 ${(radius * 2).toFixed(3)} 0` +
            `a${radius.toFixed(3)} ${radius.toFixed(3)} 0 1 0 ${(-radius * 2).toFixed(3)} 0`,
        );
      }
    });
  });
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("viewBox", `0 0 ${columns * cellWidth} ${logo.length * cellHeight}`);
  svg.setAttribute("class", "fetch-logo");
  svg.setAttribute("aria-hidden", "true");
  for (const role of ["R", "T"] as const) {
    const path = document.createElementNS(namespace, "path");
    path.setAttribute("d", paths[role].join(""));
    path.setAttribute("class", role === "R" ? "logo-ring" : "logo-thumb");
    svg.append(path);
  }
  return svg;
}

export function fetchCard(options: {
  logo: "demiarch" | "arcessa";
  host: string;
  rows: [string, string][];
}): HTMLElement {
  const logo =
    options.logo === "demiarch"
      ? brailleLogo(demiarchLogo, demiarchRoles)
      : brailleLogo(arcessaLogo, arcessaRoles);
  const info = element("div", { className: "fetch-info" });
  const title = element("p", { className: "fetch-title fetch-row" });
  title.append(
    element("strong", { text: "psyberition" }),
    element("span", { className: "fetch-at", text: "@" }),
    element("strong", { className: "fetch-host", text: options.host }),
  );
  info.append(
    title,
    element("p", {
      className: "fetch-rule fetch-row",
      text: "\u2500".repeat(11 + 1 + options.host.length),
    }),
  );
  options.rows.forEach(([key, value], index) => {
    const row = element("p", { className: "fetch-row" });
    row.style.setProperty("--row", String(index + 2));
    row.append(element("span", { className: "fetch-key", text: key }), ` ${value}`);
    info.append(row);
  });
  const swatches = element("div", { className: "fetch-swatches fetch-row" });
  swatches.style.setProperty("--row", String(options.rows.length + 3));
  for (let index = 0; index < 16; index += 1) {
    swatches.append(element("span", { className: `swatch ansi-${index}` }));
  }
  info.append(swatches);
  return element("div", {
    className: `fetch-card fetch-${options.logo}`,
    children: [logo, info],
  });
}

// ─── github-fetch ────────────────────────────────────────────────────────────────────────────
// From banner-dark.svg in PSYberition/PSYberition (621552c). The banner has no logo: the rows
// sit on the left under the psyberition@github header, with two rows of GitHub contribution
// swatches below them, then "~ ❯" and the typed name, role and motto.

export const githubRows: [string, string][] = [
  ["OS", "demiArch (Arch-based)"],
  ["WM", "Hyprland"],
  ["Terminal", "Ghostty"],
  ["Shell", "nushell"],
  ["Editor", "Neovim"],
  ["Keyboard", "Corne (ZMK)"],
  ["Engine", "Godot 4"],
  ["Langs", "Kotlin, Shell, GDScript, Lua, JavaScript"],
];

const githubSwatches = [
  ["#212830", "#4493f8", "#033a16", "#196c2e", "#2ea043", "#56d364", "#3fb950", "#79c0ff"],
  ["#196c2e", "#2ea043", "#56d364", "#3fb950", "#79c0ff", "#212830", "#4493f8", "#033a16"],
];

const typedLines = [
  { text: "PSYberition", className: "github-typed-name" },
  {
    text: "Developer of Linux systems, Android apps, and custom tools",
    className: "github-typed-role",
  },
  { text: "build --dont-settle", className: "github-typed-motto" },
];

const typingDelay = 450;
const characterDelay = 55;
const linePause = 300;

function bannerPrompt(): HTMLElement {
  return element("span", {
    className: "github-prompt",
    children: [
      element("span", { className: "github-prompt-path", text: "~" }),
      element("span", { className: "github-prompt-label", text: " \u276F" }),
    ],
  });
}

/** Types the banner's intro one character at a time, moving the underline cursor along. */
function typeIntro(lines: HTMLElement[], cursor: HTMLElement): void {
  if (reducedMotion()) {
    lines.forEach((line, index) => (line.textContent = typedLines[index].text));
    lines[lines.length - 1].after(cursor);
    return;
  }
  let lineIndex = 0;
  let characterCount = 0;
  const step = () => {
    if (!cursor.isConnected) return;
    const line = lines[lineIndex];
    const text = typedLines[lineIndex].text;
    characterCount += 1;
    line.textContent = text.slice(0, characterCount);
    line.after(cursor);
    if (characterCount < text.length) {
      setTimeout(step, characterDelay);
    } else if (lineIndex < lines.length - 1) {
      lineIndex += 1;
      characterCount = 0;
      setTimeout(step, linePause);
    }
  };
  setTimeout(step, typingDelay);
}

export function githubCard(): HTMLElement {
  const info = element("div", { className: "fetch-info" });
  const title = element("p", { className: "fetch-title fetch-row" });
  title.append(
    element("strong", { text: "psyberition" }),
    element("span", { className: "fetch-at", text: "@" }),
    element("strong", { className: "fetch-host", text: "github" }),
  );
  info.append(
    title,
    element("p", { className: "fetch-rule fetch-row", text: "\u2500".repeat(18) }),
  );
  githubRows.forEach(([key, value], index) => {
    const row = element("p", { className: "fetch-row" });
    row.style.setProperty("--row", String(index + 2));
    row.append(
      element("span", { className: "fetch-key github-key", text: key }),
      element("span", { className: "github-colon", text: " :" }),
      " " + value,
    );
    info.append(row);
  });
  const swatches = element("div", { className: "github-swatches fetch-row" });
  swatches.style.setProperty("--row", String(githubRows.length + 3));
  for (const swatchRow of githubSwatches) {
    swatches.append(
      element("div", {
        className: "github-swatch-row",
        children: swatchRow.map((color) =>
          element("span", {
            className: "github-swatch",
            attributes: { style: "background:" + color },
          }),
        ),
      }),
    );
  }
  info.append(swatches);

  const typed = typedLines.map((entry) =>
    element("span", { className: "github-typed " + entry.className }),
  );
  const cursor = element("span", {
    className: "github-cursor",
    attributes: { "aria-hidden": "true" },
  });
  const intro = element("div", {
    className: "github-intro fetch-row",
    attributes: { "aria-label": typedLines.map((entry) => entry.text).join(". ") },
    children: [
      bannerPrompt(),
      element("div", {
        className: "github-typed-lines",
        children: [
          element("p", { className: "github-typed-line", children: [typed[0], cursor] }),
          element("p", { className: "github-typed-line", children: [typed[1]] }),
          element("p", { className: "github-typed-line", children: [typed[2]] }),
        ],
      }),
    ],
  });
  intro.style.setProperty("--row", String(githubRows.length + 4));
  for (const line of intro.querySelectorAll<HTMLElement>(".github-typed")) {
    line.setAttribute("aria-hidden", "true");
  }
  typeIntro([...intro.querySelectorAll<HTMLElement>(".github-typed")], cursor);

  const command = bannerPrompt();
  command.append(" github-fetch");
  return element("div", {
    className: "fetch-card fetch-github",
    children: [
      element("div", {
        className: "github-command",
        children: [
          command,
          element("span", { className: "github-host", text: "psyberition@github" }),
        ],
      }),
      info,
      intro,
    ],
  });
}
