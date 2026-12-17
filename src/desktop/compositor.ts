import { appIcon } from "../shared/brand";
import { clamp, element } from "../shared/dom";
import {
  cssCurves,
  curves,
  durations,
  reducedMotion,
  springState,
  stepSpring,
  tween,
  type SpringState,
} from "../shared/motion";
import type { DesktopMode } from "../shared/preferences";
import { containsPoint, demiarchMaster, masterLayout, rectCenter } from "./layout";
import type {
  AppDefinition,
  AppInstance,
  DesktopApi,
  Direction,
  OpenOptions,
  Rect,
} from "./types";
import type { WobbleRenderer } from "./wobble";

// ─── Compositor ──────────────────────────────────────────────────────────────────────────────
// A small Hyprland: workspaces 1 to 5, the centered master layout for tiling, floating
// windows with hyprbars for standard, and window motion on the "easy" spring from
// visuals.lua (mass 1, stiffness 238.12, damping 24.21). Windows pop in from 87%.

export interface ManagedWindow {
  id: number;
  app: AppDefinition;
  title: string;
  element: HTMLElement;
  frame: HTMLElement;
  bar: HTMLElement;
  titleLabel: HTMLElement;
  body: HTMLElement;
  workspace: number;
  floating: boolean;
  fullscreen: boolean;
  maximized: boolean;
  minimized: boolean;
  floatRect: Rect;
  x: SpringState;
  y: SpringState;
  width: SpringState;
  height: SpringState;
  scale: SpringState;
  focusOffset: number;
  instance: AppInstance | null;
  closing: boolean;
  dragging: boolean;
  renderedTransform: string;
  renderedSize: string;
}

type ChangeListener = () => void;
const workspaceCount = 5;
const gapsOut = 16;
const barReserve = 46;
const borderSize = 3;
const minimumSize = { width: 260, height: 160 };

export class Compositor {
  readonly windows = new Map<number, ManagedWindow>();
  activeWorkspace = 3;
  barHidden = false;
  masterFactor = demiarchMaster.masterFactor;
  api: DesktopApi | null = null;
  pluginEnabled: (name: string) => boolean = () => true;
  wobbleEnabled: () => boolean = () => true;

  private readonly workspaceLayers: HTMLElement[] = [];
  private readonly order: number[][] = [];
  private readonly focusHistory: number[][] = [];
  private readonly listeners = new Set<ChangeListener>();
  private currentMode: DesktopMode;
  private nextId = 1;
  private zCounter = 10;
  private cascadeStep = 0;
  private frameHandle = 0;
  private lastFrame = 0;
  private wobbleRenderer: Promise<WobbleRenderer> | null = null;

  constructor(
    readonly layer: HTMLElement,
    mode: DesktopMode,
  ) {
    this.currentMode = mode;
    for (let workspace = 0; workspace <= workspaceCount; workspace += 1) {
      this.order.push([]);
      this.focusHistory.push([]);
      const workspaceLayer = element("div", {
        className: "workspace",
        attributes: { "data-workspace": String(workspace) },
      });
      workspaceLayer.hidden = workspace !== this.activeWorkspace;
      this.workspaceLayers.push(workspaceLayer);
      if (workspace > 0) layer.append(workspaceLayer);
    }
    addEventListener("resize", () => this.relayout(false));
  }

  // ─── Events ────────────────────────────────────────────────────────────────────────────────

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  // ─── Geometry ──────────────────────────────────────────────────────────────────────────────

  mode(): DesktopMode {
    return this.currentMode;
  }

  workArea(): Rect {
    const top = (this.barHidden ? 0 : barReserve) + gapsOut;
    // Six floating panels: one row along the top, one along the bottom, in both modes.
    const bottomBar = this.barHidden ? 0 : barReserve;
    return {
      x: gapsOut,
      y: top,
      width: innerWidth - gapsOut * 2,
      height: innerHeight - top - gapsOut - bottomBar,
    };
  }

  private defaultFloatRect(window: ManagedWindow): Rect {
    const area = this.workArea();
    const size =
      this.currentMode === "standard"
        ? { width: 0.62, height: 0.68 }
        : (window.app.floatSize ?? { width: 0.5, height: 0.6 });
    const width = Math.max(minimumSize.width, Math.round(innerWidth * size.width));
    const height = Math.max(minimumSize.height, Math.round(innerHeight * size.height));
    const offset = (this.cascadeStep % 6) * 32;
    this.cascadeStep += 1;
    return {
      x: clamp(
        area.x + (area.width - width) / 2 + offset - 64,
        area.x,
        area.x + area.width - width,
      ),
      y: clamp(
        area.y + (area.height - height) / 2 + offset - 64,
        area.y,
        area.y + Math.max(0, area.height - height),
      ),
      width: Math.min(width, area.width),
      height: Math.min(height, area.height),
    };
  }

  currentRect(window: ManagedWindow): Rect {
    return {
      x: window.x.value,
      y: window.y.value,
      width: window.width.value,
      height: window.height.value,
    };
  }

  // ─── Opening and closing ───────────────────────────────────────────────────────────────────

  open(app: AppDefinition, options: OpenOptions = {}): ManagedWindow {
    const existing = app.singleInstance
      ? [...this.windows.values()].find((window) => window.app.id === app.id && !window.closing)
      : undefined;
    if (existing) {
      if (existing.minimized) this.restore(existing.id);
      this.focus(existing.id, "keyboard");
      return existing;
    }

    const id = this.nextId;
    this.nextId += 1;
    const workspace = options.workspace ?? this.activeWorkspace;
    const titleLabel = element("span", { className: "hyprbar-title", text: app.name });
    const button = (name: string, glyph: string, label: string) =>
      element("button", {
        className: `hyprbar-button ${name}`,
        text: glyph,
        attributes: {
          type: "button",
          "aria-label": label,
          "data-action": name,
          tabindex: "-1",
        },
      });
    const bar = element("header", {
      className: "hyprbar",
      children: [
        titleLabel,
        element("div", {
          className: "hyprbar-buttons",
          children: [
            button("minimize", "\u2013", "Minimize"),
            button("maximize", "\u25a1", "Maximize"),
            button("close", "\u2715", "Close"),
          ],
        }),
      ],
    });
    const body = element("div", { className: "window-body" });
    const frame = element("div", { className: "window-frame", children: [bar, body] });
    const windowElement = element("section", {
      className: "window opening",
      attributes: {
        "aria-label": app.name,
        tabindex: "-1",
        "data-app": app.id,
        "data-window": String(id),
      },
      children: [
        element("div", { className: "resize-zone", attributes: { "aria-hidden": "true" } }),
        frame,
      ],
    });

    const area = this.workArea();
    const startRect: Rect = {
      x: area.x + area.width / 2 - 200,
      y: area.y + area.height / 2 - 150,
      width: 400,
      height: 300,
    };
    const managed: ManagedWindow = {
      id,
      app,
      title: app.name,
      element: windowElement,
      frame,
      bar,
      titleLabel,
      body,
      workspace,
      floating: this.currentMode === "standard" || options.floating === true,
      fullscreen: false,
      maximized: false,
      minimized: false,
      floatRect: startRect,
      x: springState(startRect.x),
      y: springState(startRect.y),
      width: springState(startRect.width),
      height: springState(startRect.height),
      scale: springState(0.87),
      focusOffset: 0,
      instance: null,
      closing: false,
      dragging: false,
      renderedTransform: "",
      renderedSize: "",
    };
    managed.floatRect = this.defaultFloatRect(managed);
    this.windows.set(id, managed);
    this.order[workspace]?.push(id);
    this.workspaceLayers[workspace]?.append(windowElement);
    this.wireWindow(managed);

    // New windows appear at their final place and pop in from 87%.
    const targets = this.computeTargets();
    const target = targets.get(id) ?? managed.floatRect;
    for (const key of ["x", "y", "width", "height"] as const) {
      managed[key].value = target[key];
      managed[key].target = target[key];
    }
    managed.scale.target = 1;
    if (reducedMotion()) managed.scale.value = 1;
    this.applyTargets(targets, true);
    windowElement.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: reducedMotion() ? 0 : durations.fadeIn,
      easing: cssCurves.almostLinear,
    });
    requestAnimationFrame(() => windowElement.classList.remove("opening"));

    const context = {
      desktop: this.requireApi(),
      windowId: id,
      argument: options.argument,
      setTitle: (title: string) => this.setTitle(id, title),
      close: () => this.close(id),
    };
    void Promise.resolve(app.mount(body, context)).then((instance) => {
      managed.instance = instance;
      if (this.focusedId() === id) instance.focus?.();
    });
    if (options.focus !== false) this.focus(id, "open");
    // focus() skips raising a window that is already first in the focus history, so a newly
    // opened floating window gets raised here to sit above the other floating windows.
    if (managed.floating && !managed.minimized) this.raise(managed);
    this.render(managed);
    this.startLoop();
    this.emit();
    return managed;
  }

  private requireApi(): DesktopApi {
    if (!this.api) throw new Error("Desktop API not attached");
    return this.api;
  }

  close(id: number): void {
    const window = this.windows.get(id);
    if (!window || window.closing) return;
    window.closing = true;
    window.element.classList.add("closing");
    const wasFocused = this.focusedId() === id;
    this.removeFromLists(window);
    this.relayout(true);
    if (wasFocused) this.focusFallback(window.workspace);
    const startScale = window.scale.value;
    window.element.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: reducedMotion() ? 0 : durations.fadeOut,
      easing: cssCurves.almostLinear,
      fill: "forwards",
    });
    void tween(durations.windowsOut, curves.linear, (progress) => {
      window.scale.value = startScale + (0.87 - startScale) * progress;
      window.scale.target = window.scale.value;
      this.render(window);
    }).then(() => {
      window.instance?.destroy?.();
      window.element.remove();
      this.windows.delete(id);
      this.emit();
    });
    this.emit();
  }

  private removeFromLists(window: ManagedWindow): void {
    for (const list of [...this.order, ...this.focusHistory]) {
      const index = list.indexOf(window.id);
      if (index >= 0) list.splice(index, 1);
    }
  }

  setTitle(id: number, title: string): void {
    const window = this.windows.get(id);
    if (!window) return;
    window.title = title;
    window.titleLabel.textContent = title;
    window.element.setAttribute("aria-label", title);
    this.emit();
  }

  // ─── Focus ─────────────────────────────────────────────────────────────────────────────────

  focusedId(): number | null {
    const history = this.focusHistory[this.activeWorkspace] ?? [];
    for (const id of history) {
      const window = this.windows.get(id);
      if (window && !window.minimized && !window.closing) return id;
    }
    return null;
  }

  focusedWindow(): ManagedWindow | null {
    const id = this.focusedId();
    return id === null ? null : (this.windows.get(id) ?? null);
  }

  focus(id: number, reason: "keyboard" | "mouse" | "click" | "open"): void {
    const window = this.windows.get(id);
    if (!window || window.closing) return;
    if (window.workspace !== this.activeWorkspace)
      this.switchWorkspace(window.workspace, false);
    if (window.minimized) this.restore(id);
    const history = this.focusHistory[window.workspace];
    if (!history) return;
    const previous = history[0];
    if (previous !== id) {
      const index = history.indexOf(id);
      if (index >= 0) history.splice(index, 1);
      history.unshift(id);
      for (const other of this.windows.values()) {
        other.element.classList.toggle("active", other.id === id);
      }
      if (window.floating || this.currentMode === "standard") this.raise(window);
      if (reason !== "open" && this.pluginEnabled("hyprfocus")) this.focusSlide(window);
      this.emit();
    }
    if (reason !== "mouse" || this.currentMode === "tiling") {
      if (window.instance?.focus) window.instance.focus();
      else window.element.focus({ preventScroll: true });
    }
  }

  private raise(window: ManagedWindow): void {
    this.zCounter += 1;
    window.element.style.zIndex = String(this.zCounter);
  }

  /** hyprfocus: the focused window slides up slide_height 5 and back, 100 ms each way. */
  private focusSlide(window: ManagedWindow): void {
    void tween(durations.hyprfocus, curves.hyprfocus, (progress) => {
      window.focusOffset = -5 * progress;
      this.render(window);
    }).then(() =>
      tween(durations.hyprfocus, curves.hyprfocus, (progress) => {
        window.focusOffset = -5 * (1 - progress);
        this.render(window);
      }),
    );
  }

  private focusFallback(workspace: number): void {
    const history = this.focusHistory[workspace] ?? [];
    const next = history.find((id) => {
      const candidate = this.windows.get(id);
      return candidate !== undefined && !candidate.minimized && !candidate.closing;
    });
    for (const other of this.windows.values()) {
      other.element.classList.toggle("active", other.id === next);
    }
    if (next !== undefined) {
      history.splice(history.indexOf(next), 1);
      history.unshift(next);
      const window = this.windows.get(next);
      if (window?.instance?.focus) window.instance.focus();
      else window?.element.focus({ preventScroll: true });
    } else {
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    this.emit();
  }

  focusDirection(direction: Direction): void {
    const current = this.focusedWindow();
    const candidates = this.visibleWindows().filter((window) => window.id !== current?.id);
    if (!current) {
      const first = candidates[0];
      if (first) this.focus(first.id, "keyboard");
      return;
    }
    const best = this.neighbor(current, candidates, direction);
    if (best) this.focus(best.id, "keyboard");
  }

  private neighbor(
    from: ManagedWindow,
    candidates: ManagedWindow[],
    direction: Direction,
  ): ManagedWindow | null {
    const origin = rectCenter(this.currentRect(from));
    let best: ManagedWindow | null = null;
    let bestScore = Infinity;
    for (const candidate of candidates) {
      const center = rectCenter(this.currentRect(candidate));
      const deltaX = center.x - origin.x;
      const deltaY = center.y - origin.y;
      const along =
        direction === "left"
          ? -deltaX
          : direction === "right"
            ? deltaX
            : direction === "up"
              ? -deltaY
              : deltaY;
      const across = direction === "left" || direction === "right" ? deltaY : deltaX;
      if (along <= 1) continue;
      const score = along + Math.abs(across) * 2;
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  }

  visibleWindows(): ManagedWindow[] {
    return [...this.windows.values()].filter(
      (window) =>
        window.workspace === this.activeWorkspace && !window.minimized && !window.closing,
    );
  }

  swapDirection(direction: Direction): void {
    const current = this.focusedWindow();
    if (!current || current.floating) return;
    const tiled = this.visibleWindows().filter((window) => !window.floating);
    const target = this.neighbor(current, tiled, direction);
    if (!target) return;
    const list = this.order[this.activeWorkspace];
    if (!list) return;
    const first = list.indexOf(current.id);
    const second = list.indexOf(target.id);
    list[first] = target.id;
    list[second] = current.id;
    this.relayout(true);
    this.emit();
  }

  adjustMasterFactor(change: number): void {
    this.masterFactor = clamp(this.masterFactor + change, 0.2, 0.8);
    this.relayout(true);
  }

  // ─── Window state ──────────────────────────────────────────────────────────────────────────

  toggleFloating(id = this.focusedId()): void {
    const window = id === null ? null : this.windows.get(id);
    if (!window || this.currentMode === "standard") return;
    window.floating = !window.floating;
    window.element.classList.toggle("floating", window.floating);
    if (window.floating) {
      window.floatRect = this.defaultFloatRect(window);
      this.raise(window);
    } else {
      window.element.style.zIndex = "";
    }
    this.relayout(true);
    this.emit();
  }

  toggleFullscreen(id = this.focusedId()): void {
    const window = id === null ? null : this.windows.get(id);
    if (!window) return;
    window.fullscreen = !window.fullscreen;
    window.element.classList.toggle("fullscreen", window.fullscreen);
    if (window.fullscreen) this.raise(window);
    this.relayout(true);
    this.emit();
  }

  toggleMaximize(id: number): void {
    const window = this.windows.get(id);
    if (!window) return;
    window.maximized = !window.maximized;
    window.element.classList.toggle("maximized", window.maximized);
    this.relayout(true);
    this.emit();
  }

  minimize(id: number): void {
    const window = this.windows.get(id);
    if (!window || window.minimized) return;
    window.minimized = true;
    const wasFocused = this.focusedId() === id;
    const startScale = window.scale.value;
    window.element.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: reducedMotion() ? 0 : durations.fadeOut,
      easing: cssCurves.almostLinear,
    });
    void tween(durations.windowsOut, curves.linear, (progress) => {
      window.scale.value = startScale + (0.87 - startScale) * progress;
      window.scale.target = window.scale.value;
      this.render(window);
    }).then(() => {
      if (window.minimized) window.element.hidden = true;
    });
    if (wasFocused) this.focusFallback(window.workspace);
    this.relayout(true);
    this.emit();
  }

  restore(id: number): void {
    const window = this.windows.get(id);
    if (!window || !window.minimized) return;
    window.minimized = false;
    window.element.hidden = false;
    if (window.workspace !== this.activeWorkspace)
      this.moveToWorkspace(id, this.activeWorkspace);
    window.scale.value = 0.87;
    window.scale.target = 1;
    window.element.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: reducedMotion() ? 0 : durations.fadeIn,
      easing: cssCurves.almostLinear,
    });
    this.relayout(true);
    this.focus(id, "click");
    this.emit();
  }

  // ─── Workspaces ────────────────────────────────────────────────────────────────────────────

  switchWorkspace(workspace: number, focusLast = true): void {
    if (workspace === this.activeWorkspace || workspace < 1 || workspace > workspaceCount)
      return;
    const outgoing = this.workspaceLayers[this.activeWorkspace];
    const incoming = this.workspaceLayers[workspace];
    this.activeWorkspace = workspace;
    const timing = {
      duration: reducedMotion() ? 0 : durations.workspaces,
      easing: cssCurves.almostLinear,
    };
    if (outgoing) {
      outgoing
        .animate([{ opacity: 1 }, { opacity: 0 }], timing)
        .finished.then(() => {
          if (this.workspaceLayers[this.activeWorkspace] !== outgoing) outgoing.hidden = true;
        })
        .catch(() => undefined);
    }
    if (incoming) {
      incoming.hidden = false;
      incoming.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    }
    this.relayout(false);
    for (const other of this.windows.values()) {
      other.element.classList.toggle("active", other.id === this.focusedId());
    }
    if (focusLast) {
      const id = this.focusedId();
      const window = id === null ? null : this.windows.get(id);
      if (window) window.instance?.focus?.();
    }
    this.emit();
  }

  moveToWorkspace(id: number, workspace: number): void {
    const window = this.windows.get(id);
    if (!window || workspace < 1 || workspace > workspaceCount) return;
    if (window.workspace === workspace) return;
    const from = window.workspace;
    const wasFocused = this.focusedId() === id;
    this.removeFromLists(window);
    window.workspace = workspace;
    this.order[workspace]?.push(id);
    this.focusHistory[workspace]?.unshift(id);
    this.workspaceLayers[workspace]?.append(window.element);
    if (wasFocused && from === this.activeWorkspace) this.focusFallback(from);
    this.relayout(true);
    this.emit();
  }

  workspaceHasWindows(workspace: number): boolean {
    return (this.order[workspace]?.length ?? 0) > 0;
  }

  // ─── Mode ──────────────────────────────────────────────────────────────────────────────────

  setMode(mode: DesktopMode): void {
    if (mode === this.currentMode) return;
    this.currentMode = mode;
    this.cascadeStep = 0;
    for (const window of this.windows.values()) {
      window.maximized = false;
      window.fullscreen = false;
      window.element.classList.remove("maximized", "fullscreen");
      window.floating = mode === "standard";
      window.element.classList.toggle("floating", window.floating);
      if (mode === "standard") window.floatRect = this.defaultFloatRect(window);
    }
    this.relayout(true);
    this.emit();
  }

  setBarHidden(hidden: boolean): void {
    this.barHidden = hidden;
    this.relayout(true);
    this.emit();
  }

  // ─── Layout ────────────────────────────────────────────────────────────────────────────────

  private computeTargets(): Map<number, Rect> {
    const area = this.workArea();
    const targets = new Map<number, Rect>();
    for (let workspace = 1; workspace <= workspaceCount; workspace += 1) {
      const tiled = (this.order[workspace] ?? []).filter((id) => {
        const window = this.windows.get(id);
        return (
          window &&
          !window.floating &&
          !window.minimized &&
          !window.closing &&
          !window.fullscreen
        );
      });
      const layout = masterLayout(tiled, area, {
        ...demiarchMaster,
        masterFactor: this.masterFactor,
      });
      for (const [id, rect] of layout) targets.set(id, rect);
    }
    for (const window of this.windows.values()) {
      if (window.fullscreen) {
        targets.set(window.id, { x: 0, y: 0, width: innerWidth, height: innerHeight });
      } else if (window.floating) {
        targets.set(window.id, window.maximized ? area : window.floatRect);
      }
    }
    return targets;
  }

  relayout(animate: boolean): void {
    this.applyTargets(this.computeTargets(), animate);
  }

  private applyTargets(targets: Map<number, Rect>, animate: boolean): void {
    const snap = !animate || reducedMotion();
    for (const [id, rect] of targets) {
      const window = this.windows.get(id);
      if (!window || window.dragging) continue;
      for (const key of ["x", "y", "width", "height"] as const) {
        window[key].target = rect[key];
        if (snap) {
          window[key].value = rect[key];
          window[key].velocity = 0;
        }
      }
      if (snap) this.render(window);
    }
    this.startLoop();
  }

  // ─── Frame loop ────────────────────────────────────────────────────────────────────────────

  private startLoop(): void {
    if (this.frameHandle) return;
    this.lastFrame = performance.now();
    const frame = (now: number) => {
      const deltaSeconds = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      let moving = false;
      for (const window of this.windows.values()) {
        let windowMoving = false;
        for (const key of ["x", "y", "width", "height", "scale"] as const) {
          if (stepSpring(window[key], deltaSeconds)) windowMoving = true;
        }
        if (windowMoving) {
          moving = true;
          this.render(window);
        }
      }
      if (moving) this.frameHandle = requestAnimationFrame(frame);
      else {
        this.frameHandle = 0;
        for (const window of this.windows.values()) {
          this.render(window);
          window.instance?.resized?.();
        }
      }
    };
    this.frameHandle = requestAnimationFrame(frame);
  }

  render(window: ManagedWindow): void {
    const transform =
      `translate3d(${window.x.value.toFixed(2)}px, ` +
      `${(window.y.value + window.focusOffset).toFixed(2)}px, 0) ` +
      `scale(${window.scale.value.toFixed(4)})`;
    if (transform !== window.renderedTransform) {
      window.element.style.transform = transform;
      window.renderedTransform = transform;
    }
    const size = `${Math.round(window.width.value)}x${Math.round(window.height.value)}`;
    if (size !== window.renderedSize) {
      window.element.style.width = `${Math.round(window.width.value)}px`;
      window.element.style.height = `${Math.round(window.height.value)}px`;
      window.renderedSize = size;
    }
  }

  // ─── Pointer: focus, move, resize ──────────────────────────────────────────────────────────

  private wireWindow(window: ManagedWindow): void {
    const windowElement = window.element;
    windowElement.addEventListener(
      "pointerdown",
      (event) => {
        if (window.closing) return;
        this.focus(window.id, "click");
        const target = event.target as HTMLElement;
        if (event.button !== 0) return;
        if (target.closest(".hyprbar-button")) return;
        if (target.classList.contains("resize-zone") && window.floating && !window.maximized) {
          event.preventDefault();
          this.beginResize(window, event);
          return;
        }
        const onBar = target.closest(".hyprbar") !== null;
        if (event.altKey || (onBar && window.floating)) {
          event.preventDefault();
          this.beginMove(window, event);
        }
      },
      { capture: true },
    );

    windowElement.addEventListener("pointerenter", (event) => {
      if (this.currentMode !== "tiling" || event.buttons !== 0 || window.closing) return;
      if (document.body.classList.contains("overlay-open")) return;
      this.focus(window.id, "mouse");
    });

    window.bar.addEventListener("pointerenter", () => {
      if (window.floating && this.wobbleEnabled()) void this.prepareWobble(window);
    });

    window.bar.addEventListener("click", (event) => {
      const action = (event.target as HTMLElement).closest<HTMLElement>("[data-action]")
        ?.dataset.action;
      if (action === "close") this.close(window.id);
      if (action === "maximize") this.toggleMaximize(window.id);
      if (action === "minimize") this.minimize(window.id);
    });
    window.bar.addEventListener("dblclick", (event) => {
      if ((event.target as HTMLElement).closest(".hyprbar-button")) return;
      this.toggleMaximize(window.id);
    });
  }

  private loadWobble(): Promise<WobbleRenderer> {
    this.wobbleRenderer ??= import("./wobble").then(
      (module) => new module.WobbleRenderer(this.layer),
    );
    return this.wobbleRenderer;
  }

  prepareWobble(window: ManagedWindow): Promise<void> {
    if (reducedMotion()) return Promise.resolve();
    return this.loadWobble().then((renderer) => renderer.prepare(window.element));
  }

  private beginMove(window: ManagedWindow, event: PointerEvent): void {
    const temporaryFloat = !window.floating;
    if (window.maximized) {
      // Dragging a maximized window restores it under the pointer, like most desktops.
      window.maximized = false;
      window.element.classList.remove("maximized");
      const ratio = (event.clientX - window.x.value) / window.width.value;
      window.floatRect = {
        ...window.floatRect,
        x: event.clientX - window.floatRect.width * ratio,
        y: event.clientY - 14,
      };
    } else {
      window.floatRect = this.currentRect(window);
    }
    if (temporaryFloat) {
      window.floating = true;
      this.raise(window);
      this.relayout(true);
    }
    window.dragging = true;
    window.element.classList.add("dragging");
    document.body.classList.add("window-dragging");
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { x: window.floatRect.x, y: window.floatRect.y };
    const useWobble = !temporaryFloat && this.wobbleEnabled() && !reducedMotion();
    let wobble: WobbleRenderer | null = null;
    if (useWobble) {
      void this.loadWobble().then((renderer) => {
        if (!window.dragging) return;
        wobble = renderer;
        renderer.begin(window.element, this.currentRect(window), {
          x: event.clientX,
          y: event.clientY,
        });
      });
    }
    window.element.setPointerCapture(event.pointerId);

    const onMove = (moveEvent: PointerEvent) => {
      const nextX = origin.x + moveEvent.clientX - startX;
      // No clamping while dragging: the grab point must stay exactly under the pointer,
      // even near the screen edges or over the panels. Letting go keeps it where it is.
      const nextY = origin.y + moveEvent.clientY - startY;
      window.floatRect = { ...window.floatRect, x: nextX, y: nextY };
      for (const key of ["x", "y", "width", "height"] as const) {
        window[key].value = window.floatRect[key];
        window[key].target = window.floatRect[key];
        window[key].velocity = 0;
      }
      this.render(window);
      wobble?.move(this.currentRect(window));
    };
    const onUp = (upEvent: PointerEvent) => {
      window.element.removeEventListener("pointermove", onMove);
      window.element.removeEventListener("pointerup", onUp);
      window.element.removeEventListener("pointercancel", onUp);
      window.dragging = false;
      window.element.classList.remove("dragging");
      document.body.classList.remove("window-dragging");
      wobble?.release();
      if (temporaryFloat) {
        const list = this.order[window.workspace] ?? [];
        const dropTarget = this.visibleWindows().find(
          (candidate) =>
            candidate.id !== window.id &&
            !candidate.floating &&
            containsPoint(this.currentRect(candidate), upEvent.clientX, upEvent.clientY),
        );
        if (dropTarget) {
          const from = list.indexOf(window.id);
          const to = list.indexOf(dropTarget.id);
          list[from] = dropTarget.id;
          list[to] = window.id;
        }
        window.floating = false;
        window.element.style.zIndex = "";
      }
      this.relayout(true);
      this.emit();
    };
    window.element.addEventListener("pointermove", onMove);
    window.element.addEventListener("pointerup", onUp);
    window.element.addEventListener("pointercancel", onUp);
  }

  private beginResize(window: ManagedWindow, event: PointerEvent): void {
    const rect = this.currentRect(window);
    const edgeSize = 14;
    const left = event.clientX < rect.x + edgeSize;
    const right = event.clientX > rect.x + rect.width - edgeSize;
    const top = event.clientY < rect.y + edgeSize;
    const bottom = event.clientY > rect.y + rect.height - edgeSize;
    const startX = event.clientX;
    const startY = event.clientY;
    window.dragging = true;
    const zone = event.target as HTMLElement;
    zone.setPointerCapture(event.pointerId);
    const onMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;
      const next = { ...rect };
      if (right) next.width = Math.max(minimumSize.width, rect.width + deltaX);
      if (bottom) next.height = Math.max(minimumSize.height, rect.height + deltaY);
      if (left) {
        next.width = Math.max(minimumSize.width, rect.width - deltaX);
        next.x = rect.x + rect.width - next.width;
      }
      if (top) {
        next.height = Math.max(minimumSize.height, rect.height - deltaY);
        next.y = rect.y + rect.height - next.height;
      }
      window.floatRect = next;
      for (const key of ["x", "y", "width", "height"] as const) {
        window[key].value = next[key];
        window[key].target = next[key];
      }
      this.render(window);
    };
    const onUp = () => {
      zone.removeEventListener("pointermove", onMove);
      zone.removeEventListener("pointerup", onUp);
      zone.removeEventListener("pointercancel", onUp);
      window.dragging = false;
      window.instance?.resized?.();
    };
    zone.addEventListener("pointermove", onMove);
    zone.addEventListener("pointerup", onUp);
    zone.addEventListener("pointercancel", onUp);
  }

  /** Which resize cursor an edge of the resize zone should show. */
  static edgeCursor(window: ManagedWindow, clientX: number, clientY: number): string {
    const edgeSize = 14;
    const left = clientX < window.x.value + edgeSize;
    const right = clientX > window.x.value + window.width.value - edgeSize;
    const top = clientY < window.y.value + edgeSize;
    const bottom = clientY > window.y.value + window.height.value - edgeSize;
    if ((left && top) || (right && bottom)) return "nwse-resize";
    if ((right && top) || (left && bottom)) return "nesw-resize";
    if (left || right) return "ew-resize";
    return "ns-resize";
  }

  iconFor(window: ManagedWindow): string {
    return appIcon(window.app.icon, "app-icon small");
  }

  bordersPlusPlus(enabled: boolean): void {
    this.layer.classList.toggle("borders-plus-plus", enabled);
  }

  get borderSize(): number {
    return borderSize;
  }
}
