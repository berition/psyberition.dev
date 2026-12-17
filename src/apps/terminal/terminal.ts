import type { AppContext, AppInstance } from "../../desktop/types";
import { element, escapeHtml } from "../../shared/dom";
import { commands, nuError, parseLine, type Shell } from "./commands";
import { VirtualFileSystem } from "./filesystem";

// ─── Ghostty ─────────────────────────────────────────────────────────────────────────────────
// demiArch's terminal: Ghostty in Maple Mono NF, matugen colors (background on_secondary_fixed,
// cursor primary), running nushell with the prompt "~ 󰅂".

const sharedFileSystem = new VirtualFileSystem();
const sharedHistory: string[] = [];
const sessionStart = Date.now();
let entryCounter = 0;

export function mountTerminal(container: HTMLElement, context: AppContext): AppInstance {
  const output = element("div", { className: "terminal-output" });
  const promptPath = element("span", { className: "prompt-path" });
  const promptLabel = element("span", { className: "prompt-label" });
  const before = element("span", { className: "terminal-before" });
  const cursor = element("span", { className: "terminal-cursor", text: " " });
  const after = element("span", { className: "terminal-after" });
  const promptLine = element("div", {
    className: "terminal-prompt-line",
    children: [promptPath, promptLabel, before, cursor, after],
  });
  const input = element("input", {
    className: "terminal-input",
    attributes: {
      type: "text",
      "aria-label": "Terminal: type a command, or help",
      autocapitalize: "off",
      autocomplete: "off",
      spellcheck: "false",
      enterkeyhint: "go",
    },
  });
  const scroller = element("div", {
    className: "terminal-scroll",
    attributes: { role: "log", "aria-live": "polite" },
    children: [output, promptLine],
  });
  const terminal = element("div", { className: "terminal", children: [scroller, input] });
  container.append(terminal);

  let historyIndex = -1;
  let draft = "";
  let busy = false;
  let secretResolver: ((value: string) => void) | null = null;

  const shell: Shell = {
    fs: sharedFileSystem,
    cwd: sharedFileSystem.home,
    history: sharedHistory,
    entryNumber: 0,
    desktop: context.desktop,
    startedAt: sessionStart,
    print(text, className) {
      output.append(element("div", { className: `terminal-line ${className ?? ""}`, text }));
      trim();
    },
    printHtml(html) {
      output.append(element("div", { className: "terminal-line", html }));
      trim();
    },
    printNode(node) {
      output.append(node);
      trim();
    },
    clear() {
      output.replaceChildren();
    },
    close() {
      context.close();
    },
    readSecret(prompt) {
      return new Promise((resolve) => {
        secretResolver = resolve;
        promptPath.textContent = "";
        promptLabel.textContent = prompt;
        promptLine.hidden = false;
        input.value = "";
        input.type = "password";
        render();
      });
    },
  };

  const trim = () => {
    while (output.childElementCount > 400) output.firstElementChild?.remove();
    scroller.scrollTop = scroller.scrollHeight;
  };

  const renderPrompt = () => {
    promptPath.textContent = sharedFileSystem.display(shell.cwd);
    promptLabel.textContent = " \u{f0142} ";
    context.setTitle(`${sharedFileSystem.display(shell.cwd)} - nu`);
  };

  const render = () => {
    const value = input.type === "password" ? "" : input.value;
    const position = input.selectionStart ?? value.length;
    before.textContent = value.slice(0, position);
    cursor.textContent = value.charAt(position) || " ";
    after.textContent = value.slice(position + 1);
    scroller.scrollTop = scroller.scrollHeight;
  };

  const echoPrompt = (line: string) => {
    output.append(
      element("div", {
        className: "terminal-line",
        html:
          `<span class="prompt-path">` +
            `${escapeHtml(sharedFileSystem.display(shell.cwd))}</span>` +
          `<span class="prompt-label"> \u{f0142} </span>${escapeHtml(line)}`,
      }),
    );
  };

  const run = async (line: string) => {
    echoPrompt(line);
    const trimmed = line.trim();
    if (!trimmed) return;
    if (sharedHistory[sharedHistory.length - 1] !== trimmed) sharedHistory.push(trimmed);
    entryCounter += 1;
    shell.entryNumber = entryCounter;
    if (trimmed.includes("|")) {
      shell.print(
        "pipelines aren't wired up in this demo; try one command at a time",
        "nu-dim",
      );
      return;
    }
    const words = parseLine(trimmed);
    const name = words[0] ?? "";
    const command = commands.get(name);
    if (!command) {
      nuError(shell, trimmed, {
        code: "nu::shell::external_command",
        title: "External command failed",
        start: 0,
        length: name.length,
        label: `executable was not found`,
        help: "No such file or directory (os error 2). Try help.",
      });
      return;
    }
    busy = true;
    promptLine.hidden = true;
    try {
      await command.run(words.slice(1), shell, trimmed);
    } catch (error) {
      shell.print(String(error), "nu-error-title");
    } finally {
      busy = false;
      promptLine.hidden = false;
      renderPrompt();
      render();
    }
  };

  const complete = () => {
    const value = input.value;
    const position = input.selectionStart ?? value.length;
    const head = value.slice(0, position);
    const wordStart = head.lastIndexOf(" ") + 1;
    const partial = head.slice(wordStart);
    const isCommand = wordStart === 0;
    const candidates = isCommand
      ? [...commands.values()]
          .filter((command) => !command.hidden)
          .map((command) => command.name)
          .filter((name) => name.startsWith(partial))
      : sharedFileSystem.complete(shell.cwd, partial, head.trimStart().startsWith("cd "));
    if (candidates.length === 0) return;
    let replacement = candidates[0] ?? partial;
    if (candidates.length > 1) {
      let prefix = replacement;
      for (const candidate of candidates) {
        while (!candidate.startsWith(prefix)) prefix = prefix.slice(0, -1);
      }
      if (prefix.length <= partial.length) {
        echoPrompt(value);
        shell.print(
          candidates
            .map(
              (candidate) =>
                candidate.split("/").filter(Boolean).pop() +
                (candidate.endsWith("/") ? "/" : ""),
            )
            .join("  "),
        );
        return;
      }
      replacement = prefix;
    } else if (isCommand || !replacement.endsWith("/")) {
      replacement += " ";
    }
    input.value = value.slice(0, wordStart) + replacement + value.slice(position);
    const caret = wordStart + replacement.length;
    input.setSelectionRange(caret, caret);
    render();
  };

  input.addEventListener("keydown", (event) => {
    if (event.altKey || event.metaKey) return;
    if (secretResolver) {
      if (event.key === "Enter") {
        event.preventDefault();
        const resolve = secretResolver;
        secretResolver = null;
        output.append(
          element("div", { className: "terminal-line", text: promptLabel.textContent ?? "" }),
        );
        input.value = "";
        input.type = "text";
        promptLine.hidden = true;
        resolve("");
      }
      return;
    }
    if (busy) {
      if (event.ctrlKey && event.key === "c") shell.print("^C");
      event.preventDefault();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const line = input.value;
      input.value = "";
      historyIndex = -1;
      render();
      void run(line);
    } else if (event.key === "Tab") {
      event.preventDefault();
      complete();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (sharedHistory.length === 0) return;
      if (historyIndex === -1) {
        draft = input.value;
        historyIndex = sharedHistory.length - 1;
      } else historyIndex = Math.max(0, historyIndex - 1);
      input.value = sharedHistory[historyIndex] ?? "";
      input.setSelectionRange(input.value.length, input.value.length);
      render();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex === -1) return;
      historyIndex += 1;
      if (historyIndex >= sharedHistory.length) {
        historyIndex = -1;
        input.value = draft;
      } else input.value = sharedHistory[historyIndex] ?? "";
      render();
    } else if (event.ctrlKey && event.key === "l") {
      event.preventDefault();
      shell.clear();
    } else if (event.ctrlKey && event.key === "c") {
      if (input.selectionStart !== input.selectionEnd) return;
      event.preventDefault();
      echoPrompt(`${input.value}^C`);
      input.value = "";
      render();
    } else if (event.ctrlKey && event.key === "u") {
      event.preventDefault();
      input.value = input.value.slice(input.selectionStart ?? 0);
      input.setSelectionRange(0, 0);
      render();
    }
  });
  for (const eventName of ["input", "select", "keyup", "click"]) {
    input.addEventListener(eventName, render);
  }
  input.addEventListener("focus", () => terminal.classList.add("focused"));
  input.addEventListener("blur", () => terminal.classList.remove("focused"));
  const focusInput = () => {
    if (!getSelection()?.toString()) input.focus({ preventScroll: true });
  };
  terminal.addEventListener("pointerup", focusInput);
  // Touch taps send a compatibility mousedown after pointerup, and its default action moves
  // focus away from the input again. Focusing on click, which comes last, keeps the keyboard.
  terminal.addEventListener("click", focusInput);

  renderPrompt();
  render();
  if (context.argument) {
    const startup = context.argument;
    setTimeout(() => void run(startup), 120);
  }

  return {
    focus: () => input.focus({ preventScroll: true }),
    resized: () => {
      scroller.scrollTop = scroller.scrollHeight;
    },
  };
}
