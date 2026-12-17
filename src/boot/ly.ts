import { element, wait } from "../shared/dom";
import { reducedMotion } from "../shared/motion";
import type { DesktopMode } from "../shared/preferences";
import { bigClockRows, lyClockText } from "./bigclock";
import { measureCells } from "./cells";
import { ColorMix } from "./colormix";
import { createCssColorMix } from "./colormix-css";

// ─── ly display manager ──────────────────────────────────────────────────────────────────────
// demiArch's /etc/ly/config.ini: colormix background, lavender #b9a8f7 border, box title
// "demiArch", big 24-hour clock, clock "%a %d %b %H:%M", errors in bold #4fd8ff.
// The session selector picks which demiArch desktop to start.

export interface LyResult {
  mode: DesktopMode;
  action: "login" | "reboot" | "shutdown";
}

const boxInnerWidth = 46;
const fieldWidth = 30;

function line(left: string, fill: string, right: string, width: number): string {
  return left + fill.repeat(width) + right;
}

function padCenter(text: string, width: number): string {
  const space = Math.max(0, width - text.length);
  const left = Math.floor(space / 2);
  return " ".repeat(left) + text + " ".repeat(space - left);
}

export async function runLy(stage: HTMLElement, initialMode: DesktopMode): Promise<LyResult> {
  const metrics = await measureCells(innerWidth < 1100 ? 14 : 16);
  const canvas = element("canvas", {
    className: "ly-canvas",
    attributes: { "aria-hidden": "true" },
  });
  // ?ly=css picks the cheap CSS background; anything else keeps the canvas ColorMix.
  const useCssBackground = new URLSearchParams(location.search).get("ly") === "css";
  const colorMix = useCssBackground
    ? null
    : new ColorMix(canvas, metrics, {
        colors: ["#141218", "#3a2380", "#764a9e"],
        framesPerSecond: 20,
        animate: !reducedMotion(),
      });
  const cssMix = useCssBackground
    ? createCssColorMix(!reducedMotion())
    : null;
  const background = cssMix ? cssMix.element : canvas;

  const sessions: { label: string; mode: DesktopMode }[] = [
    { label: "Hyprland (tiling)", mode: "tiling" },
    { label: "Hyprland (standard)", mode: "standard" },
  ];
  let sessionIndex = Math.max(
    0,
    sessions.findIndex((session) => session.mode === initialMode),
  );
  let focusedField = 2;
  let login = "psy";
  let password = "";
  let info = "berition";
  let infoIsError = false;

  const hints = element("pre", { className: "ly-hints", text: "F1 shutdown F2 reboot" });
  const clock = element("pre", { className: "ly-clock" });
  const bigClock = element("pre", {
    className: "ly-bigclock",
    attributes: { "aria-hidden": "true" },
  });
  const box = element("pre", { className: "ly-box" });
  const helper = element("p", {
    className: "ly-helper",
    text: "Press Enter or click to log in. No password needed.",
  });
  const passwordInput = element("input", {
    className: "ly-input",
    attributes: {
      type: "password",
      "aria-label": "Password (any, or none: press Enter to log in)",
      autocomplete: "off",
      spellcheck: "false",
    },
  });
  const screen = element("div", {
    className: "boot-screen ly",
    attributes: { role: "dialog", "aria-label": "ly login, demiArch" },
    children: [
      background,
      hints,
      clock,
      element("div", {
        className: "ly-center",
        children: [bigClock, box, helper],
      }),
      passwordInput,
    ],
  });
  screen.style.setProperty("--cell-width", `${metrics.width}px`);
  screen.style.setProperty("--cell-height", `${metrics.height}px`);
  screen.style.setProperty("--cell-font", `${metrics.fontSize}px`);

  const renderBox = () => {
    const width = boxInnerWidth;
    const title = " demiArch ";
    const titleStart = Math.floor((width - title.length) / 2);
    const top =
      "\u250c" +
      "\u2500".repeat(titleStart) +
      title +
      "\u2500".repeat(width - titleStart - title.length) +
      "\u2510";
    const empty = "\u2502" + " ".repeat(width) + "\u2502";
    const session = sessions[sessionIndex]?.label ?? "";
    const sessionText = `< ${session}`.padEnd(fieldWidth - 1) + ">";
    const field = (label: string, value: string, index: number) => {
      const marker = focusedField === index ? "field focused" : "field";
      const text = value.padEnd(fieldWidth).slice(0, fieldWidth);
      return (
        `\u2502 ${label.padStart(10)}  <span class="${marker}" data-field="${index}">` +
        `${escape(text)}</span>${" ".repeat(width - 13 - fieldWidth)}\u2502`
      );
    };
    const infoClass = infoIsError ? "ly-info error" : "ly-info";
    const rows = [
      top.replace(title, `<span class="ly-title">${title}</span>`),
      empty,
      `\u2502<span class="${infoClass}">${escape(padCenter(info, width))}</span>\u2502`,
      empty,
      field("wayland", sessionText, 0),
      field("login", login, 1),
      field("password", "*".repeat(password.length), 2),
      empty,
      line("\u2514", "\u2500", "\u2518", width),
    ];
    box.innerHTML = rows.join("\n");
  };
  const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

  const renderClock = () => {
    const now = new Date();
    clock.textContent = lyClockText(now);
    bigClock.textContent = bigClockRows(now).join("\n");
  };

  renderBox();
  renderClock();
  const clockTimer = window.setInterval(renderClock, 1000);
  stage.append(screen);
  colorMix?.start();
  passwordInput.focus({ preventScroll: true });

  return new Promise((resolve) => {
    let finished = false;
    const finish = async (action: LyResult["action"]) => {
      if (finished) return;
      finished = true;
      removeEventListener("keydown", onKey, true);
      if (action === "login") {
        const fillTo = Math.max(password.length, 8);
        while (password.length < fillTo && !reducedMotion()) {
          password += "*";
          renderBox();
          await wait(28);
        }
        info = "starting Hyprland...";
        renderBox();
        await wait(reducedMotion() ? 0 : 260);
      }
      clearInterval(clockTimer);
      colorMix?.stop();
      cssMix?.stop();
      screen.classList.add("leaving");
      await wait(reducedMotion() ? 0 : 220);
      screen.remove();
      resolve({ mode: sessions[sessionIndex]?.mode ?? "tiling", action });
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "F1") {
        event.preventDefault();
        void finish("shutdown");
        return;
      }
      if (event.key === "F2") {
        event.preventDefault();
        void finish("reboot");
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        void finish("login");
        return;
      }
      if (event.key === "Tab" || event.key === "ArrowDown") {
        event.preventDefault();
        focusedField = event.shiftKey ? (focusedField + 2) % 3 : (focusedField + 1) % 3;
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        focusedField = (focusedField + 2) % 3;
      } else if (
        focusedField === 0 &&
        (event.key === "ArrowLeft" || event.key === "ArrowRight")
      ) {
        event.preventDefault();
        sessionIndex = (sessionIndex + 1) % sessions.length;
      } else if (event.key === "Backspace") {
        event.preventDefault();
        if (focusedField === 1) login = login.slice(0, -1);
        if (focusedField === 2) password = password.slice(0, -1);
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        if (focusedField === 1 && login.length < fieldWidth) login += event.key;
        if (focusedField === 2 && password.length < fieldWidth) password += event.key;
        if (focusedField === 0) return;
        infoIsError = false;
        info = "berition";
      } else {
        return;
      }
      renderBox();
    };
    addEventListener("keydown", onKey, true);

    screen.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const field = target.closest<HTMLElement>("[data-field]");
      if (field?.dataset.field === "0") {
        sessionIndex = (sessionIndex + 1) % sessions.length;
        focusedField = 0;
        renderBox();
        return;
      }
      void finish("login");
    });
  });
}
