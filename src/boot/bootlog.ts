import { element } from "../shared/dom";

// ─── systemd boot log ────────────────────────────────────────────────────────────────────────
// A fast scroll of the units a demiArch install starts. kernel.printk is quieted
// (3 3 3 3), so only systemd's status lines show. Any key or click skips it.

// Unit names and order follow berition's own boot journal (journalctl -b), minus anything
// personal and minus berition's own user services.
const units: string[] = [
  "Finished Remount Root and Kernel File Systems.",
  "Finished Load Kernel Modules.",
  "Started Journal Service.",
  "Finished Load/Save OS Random Seed.",
  "Finished Apply Kernel Variables.",
  "Started User Database Manager.",
  "Finished Create Static Device Nodes in /dev.",
  "Reached target Preparation for Local File Systems.",
  "Finished Coldplug All udev Devices.",
  "Started Network Time Synchronization.",
  "Reached target System Time Set.",
  "Started Rule-based Manager for Device Events and Files.",
  "Reached target Swaps.",
  "Finished Virtual Console Setup.",
  "Reached target Local File Systems.",
  "Finished Update Boot Loader Random Seed.",
  "Started Load/Save RF Kill Switch Status.",
  "Finished Create System Files and Directories.",
  "Reached target System Initialization.",
  "Started Daily Cleanup of Temporary Directories.",
  "Reached target Timer Units.",
  "Reached target Socket Units.",
  "Started D-Bus System Message Bus.",
  "Reached target Basic System.",
  "Started Bluetooth service.",
  "Reached target Bluetooth Support.",
  "Started User Login Management.",
  "Started Hostname Service.",
  "Started Network Manager.",
  "Started WPA supplicant.",
  "Reached target Network.",
  "Finished Permit User Sessions.",
  "Started Getty on tty1.",
  "Reached target Login Prompts.",
  "Started TUI display manager.",
  "Reached target Multi-User System.",
  "Reached target Graphical Interface.",
];

export function runBootLog(stage: HTMLElement, totalMilliseconds = 2200): Promise<void> {
  return new Promise((resolve) => {
    const log = element("pre", {
      className: "bootlog-lines",
      attributes: { "aria-hidden": "true" },
    });
    const screen = element("div", {
      className: "boot-screen bootlog",
      attributes: { role: "status", "aria-label": "demiArch is booting" },
      children: [log],
    });
    stage.append(screen);

    const welcome = element("span", { className: "bootlog-line" });
    welcome.innerHTML = 'Welcome to <span class="bootlog-distro">demiArch</span>!\n\n';
    log.append(welcome);

    let index = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      removeEventListener("keydown", finish, true);
      screen.removeEventListener("pointerdown", finish);
      screen.remove();
      resolve();
    };
    const perLine = totalMilliseconds / units.length;
    let timer = 0;
    const next = () => {
      const unit = units[index];
      if (unit === undefined) {
        timer = window.setTimeout(finish, 260);
        return;
      }
      const line = element("span", { className: "bootlog-line" });
      line.innerHTML = `[<span class="bootlog-ok">  OK  </span>] ${unit}\n`;
      log.append(line);
      screen.scrollTop = screen.scrollHeight;
      index += 1;
      timer = window.setTimeout(next, perLine * (0.35 + Math.random() * 1.3));
    };
    addEventListener("keydown", finish, true);
    screen.addEventListener("pointerdown", finish);
    timer = window.setTimeout(next, 120);
  });
}
