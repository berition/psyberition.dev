import { element, wait } from "../shared/dom";

// ─── Limine boot menu ────────────────────────────────────────────────────────────────────────
// demiArch boots with Limine. The menu counts down and picks demiArch on its own; arrows and
// Enter work like the real one, and any other key boots straight away.

// berition's /boot/limine/limine.conf has a single entry, "/Arch Linux". demiArch is an
// Arch-based distro, so the entry keeps that name.
const entries = ["Arch Linux"];

export function runLimine(stage: HTMLElement, countdownSeconds = 2): Promise<void> {
  return new Promise((resolve) => {
    let selected = 0;
    let remaining = countdownSeconds;
    let countdownActive = true;
    const list = element("ol", {
      className: "limine-entries",
      attributes: { role: "listbox" },
    });
    const footer = element("p", { className: "limine-countdown" });
    const screen = element("div", {
      className: "boot-screen limine",
      attributes: { role: "dialog", "aria-label": "Limine boot menu" },
      children: [
        element("div", {
          className: "limine-frame",
          children: [
            element("p", { className: "limine-title", text: "Limine 12.11.3" }),
            list,
            element("p", {
              className: "limine-hints",
              text: "ARROWS Select    ENTER Boot    E Edit    C Console",
            }),
            footer,
          ],
        }),
      ],
    });

    const render = () => {
      list.replaceChildren(
        ...entries.map((entry, index) =>
          element("li", {
            className: index === selected ? "selected" : "",
            text: `${index === selected ? "\u2192" : " "} ${entry}`,
            attributes: { role: "option", "aria-selected": String(index === selected) },
          }),
        ),
      );
      footer.textContent = countdownActive
        ? `Booting automatically in ${remaining}, press any key to stop the countdown...`
        : "";
    };

    let finished = false;
    const boot = async () => {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      removeEventListener("keydown", onKey, true);
      screen.removeEventListener("pointerdown", onPointer);
      footer.textContent = `Booting ${entries[0]}...`;
      await wait(220);
      screen.remove();
      resolve();
    };

    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      countdownActive = false;
      if (event.key === "ArrowDown") selected = Math.min(entries.length - 1, selected + 1);
      else if (event.key === "ArrowUp") selected = Math.max(0, selected - 1);
      else {
        void boot();
        return;
      }
      render();
    };
    const onPointer = () => void boot();

    const timer = window.setInterval(() => {
      if (!countdownActive) return;
      remaining -= 1;
      if (remaining <= 0) void boot();
      else render();
    }, 1000);

    addEventListener("keydown", onKey, true);
    screen.addEventListener("pointerdown", onPointer);
    render();
    stage.append(screen);
  });
}
