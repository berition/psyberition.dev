import { appIcon } from "../shared/brand";
import { element } from "../shared/dom";
import { cssCurves, durations, reducedMotion } from "../shared/motion";
import type { NotificationRequest } from "./types";

// ─── swaync ──────────────────────────────────────────────────────────────────────────────────
// Popups in the top right, and the control center that the bell in waybar opens.
// Colors as demiArch's swaync/colors.css: notification background surface_container at 95%,
// a primary border at 35%, hover on the hover container.

interface StoredNotification extends NotificationRequest {
  id: number;
  time: Date;
}

export class Notifications {
  private readonly popups: HTMLElement;
  private readonly center: HTMLElement;
  private readonly centerList: HTMLElement;
  private readonly stored: StoredNotification[] = [];
  private nextId = 1;
  private doNotDisturb = false;
  private readonly listeners = new Set<() => void>();

  constructor(container: HTMLElement) {
    this.popups = element("div", {
      className: "swaync-popups layer",
      attributes: { "aria-live": "polite", role: "status" },
    });
    this.centerList = element("div", { className: "swaync-list" });
    const centerClose = element("button", {
      className: "swaync-close swaync-center-close",
      text: "\u2715",
      attributes: { type: "button", "aria-label": "Close notifications" },
    });
    centerClose.addEventListener("click", () => this.toggleCenter(false));
    const clearButton = element("button", {
      className: "swaync-clear",
      text: "Clear All",
      attributes: { type: "button" },
    });
    clearButton.addEventListener("click", () => {
      this.stored.length = 0;
      this.renderCenter();
      this.emit();
    });
    const dndToggle = element("button", {
      className: "swaync-dnd",
      text: "Do Not Disturb",
      attributes: { type: "button", "aria-pressed": "false" },
    });
    dndToggle.addEventListener("click", () => {
      this.doNotDisturb = !this.doNotDisturb;
      dndToggle.setAttribute("aria-pressed", String(this.doNotDisturb));
    });
    this.center = element("aside", {
      className: "swaync-center layer",
      attributes: { "aria-label": "Notifications", tabindex: "-1" },
      children: [
        element("div", {
          className: "swaync-header",
          children: [
          element("h2", { text: "Notifications" }),
          element("div", {
          className: "swaync-header-buttons",
          children: [clearButton, centerClose],
        }),
        ],
        }),
        element("div", { className: "swaync-dnd-row", children: [dndToggle] }),
        this.centerList,
      ],
    });
    this.center.hidden = true;
    container.append(this.popups, this.center);
    // Clicking anywhere outside the center closes it. The bell is left to its own toggle.
    document.addEventListener(
      "pointerdown",
      (event) => {
        if (this.center.hidden) return;
        const target = event.target as HTMLElement;
        if (this.center.contains(target) || target.closest(".waybar-notifications")) return;
        this.toggleCenter(false);
      },
      true,
    );
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!this.center.hidden) this.toggleCenter(false);
      for (const popup of [...this.popups.children]) this.dismissPopup(popup as HTMLElement);
    });
  }

  onChange(listener: () => void): void {
    this.listeners.add(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  count(): number {
    return this.stored.length;
  }

  private card(notification: StoredNotification, popup: boolean): HTMLElement {
    const actions = (notification.actions ?? []).map((action) => {
      if (action.href) {
        return element("a", {
          className: "swaync-action",
          text: action.label,
          attributes: {
            href: action.href,
            ...(action.href.startsWith("http") ? { target: "_blank", rel: "noopener me" } : {}),
          },
        });
      }
      const button = element("button", {
        className: "swaync-action",
        text: action.label,
        attributes: { type: "button" },
      });
      button.addEventListener("click", () => action.run?.());
      return button;
    });
    const close = element("button", {
      className: "swaync-close",
      text: "\u2715",
      attributes: { type: "button", "aria-label": "Dismiss notification" },
    });
    const card = element("article", {
      className: popup ? "swaync-notification popup" : "swaync-notification",
      children: [
        element("div", {
          className: "swaync-icon",
          html: appIcon(notification.icon ?? "demiarch", "app-icon"),
        }),
        element("div", {
          className: "swaync-content",
          children: [
            element("p", {
              className: "swaync-meta",
              text: `${notification.appName} \u00b7 ${notification.time.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              })}`,
            }),
            element("h3", { className: "swaync-summary", text: notification.summary }),
            notification.body
              ? element("p", { className: "swaync-body", text: notification.body })
              : null,
            actions.length
              ? element("div", { className: "swaync-actions", children: actions })
              : null,
          ],
        }),
        close,
      ],
    });
    // Clicking the notification itself dismisses a popup (links and buttons still work).
    card.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      if (target.closest("a, button")) return;
      if (popup) this.dismissPopup(card);
    });
    close.addEventListener("click", () => {
      if (popup) this.dismissPopup(card);
      else {
        const index = this.stored.findIndex((entry) => entry.id === notification.id);
        if (index >= 0) this.stored.splice(index, 1);
        this.renderCenter();
        this.emit();
      }
    });
    return card;
  }

  notify(request: NotificationRequest): void {
    const notification: StoredNotification = { ...request, id: this.nextId, time: new Date() };
    this.nextId += 1;
    this.stored.unshift(notification);
    this.renderCenter();
    this.emit();
    if (this.doNotDisturb || !this.center.hidden) return;
    const popup = this.card(notification, true);
    this.popups.prepend(popup);
    popup.animate(
      [
        { opacity: 0, transform: "translateX(24px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: reducedMotion() ? 0 : durations.layersIn, easing: cssCurves.easeOutQuint },
    );
    const timeout = request.timeout ?? 7000;
    if (timeout > 0) setTimeout(() => this.dismissPopup(popup), timeout);
  }

  private dismissPopup(popup: HTMLElement): void {
    if (!popup.isConnected) return;
    popup.style.pointerEvents = "none";
    popup
      .animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: reducedMotion() ? 0 : durations.layersOut,
        easing: "linear",
        fill: "forwards",
      })
      .finished.then(
        () => popup.remove(),
        () => popup.remove(),
      );
    // Belt and braces: a CSS animation on the popup can keep the fade from finishing.
    window.setTimeout(() => popup.remove(), durations.layersOut + 100);
  }

  private renderCenter(): void {
    const cards = this.stored.map((notification) => this.card(notification, false));
    this.centerList.replaceChildren(
      ...(cards.length
        ? cards
        : [element("p", { className: "swaync-empty", text: "No Notifications" })]),
    );
  }

  toggleCenter(force?: boolean): void {
    const show = force ?? this.center.hidden;
    if (show === !this.center.hidden) return;
    if (show) {
      for (const popup of [...this.popups.children]) popup.remove();
      this.center.hidden = false;
      this.center.animate(
        [
          { opacity: 0, transform: "translateX(32px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: reducedMotion() ? 0 : durations.layersIn, easing: cssCurves.easeOutQuint },
      );
      this.center.focus({ preventScroll: true });
    } else {
      this.center.hidden = true;
    }
  }

  get centerOpen(): boolean {
    return !this.center.hidden;
  }
}
