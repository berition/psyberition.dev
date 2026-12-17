import { preferences } from "./preferences";

// ─── Curves from demiArch's visuals.lua ──────────────────────────────────────────────────────
// Hyprland's speed unit is 100 ms, so speed 4.79 is 479 ms. Springs ignore speed.

export type Easing = (progress: number) => number;

/** A CSS-style cubic bezier from (0,0) to (1,1), solved for y at x with Newton steps. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Easing {
  const sampleX = (t: number) =>
    ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
  const sampleY = (t: number) =>
    ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;
  const slopeX = (t: number) =>
    3 * (1 - 3 * x2 + 3 * x1) * t * t + 2 * (3 * x2 - 6 * x1) * t + 3 * x1;
  return (progress: number) => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    let guess = progress;
    for (let iteration = 0; iteration < 8; iteration += 1) {
      const error = sampleX(guess) - progress;
      const slope = slopeX(guess);
      if (Math.abs(error) < 1e-5 || Math.abs(slope) < 1e-6) break;
      guess -= error / slope;
    }
    return sampleY(Math.min(1, Math.max(0, guess)));
  };
}

export const curves = {
  easeOutQuint: cubicBezier(0.23, 1, 0.32, 1),
  linear: (progress: number) => progress,
  almostLinear: cubicBezier(0.5, 0.5, 0.75, 1),
  quick: cubicBezier(0.15, 0, 0.1, 1),
  hyprfocus: cubicBezier(0.75, 0, 0.25, 1),
};

/** hl.curve("easy", { type = "spring", mass = 1, stiffness = 238.1191, damping = 24.2128 }) */
export const easySpring = { mass: 1, stiffness: 238.1191, damping: 24.21279333 };

export interface SpringState {
  value: number;
  velocity: number;
  target: number;
}

export function springState(value: number): SpringState {
  return { value, velocity: 0, target: value };
}

/** Advances a damped spring; returns true while it is still moving. */
export function stepSpring(
  state: SpringState,
  deltaSeconds: number,
  spring = easySpring,
): boolean {
  const substeps = 4;
  const step = deltaSeconds / substeps;
  for (let index = 0; index < substeps; index += 1) {
    const force =
      -spring.stiffness * (state.value - state.target) - spring.damping * state.velocity;
    state.velocity += (force / spring.mass) * step;
    state.value += state.velocity * step;
  }
  const settled = Math.abs(state.value - state.target) < 0.05 && Math.abs(state.velocity) < 0.5;
  if (settled) {
    state.value = state.target;
    state.velocity = 0;
  }
  return !settled;
}

export const durations = {
  border: 539,
  windowsOut: 149,
  fadeIn: 173,
  fadeOut: 146,
  workspaces: 194,
  layersIn: 400,
  layersOut: 150,
  hyprfocus: 100,
};

const systemReduce = matchMedia("(prefers-reduced-motion: reduce)");

export function reducedMotion(): boolean {
  const choice = preferences().motion;
  if (choice === "reduce") return true;
  if (choice === "full") return false;
  return systemReduce.matches;
}

/** Runs a timed tween on requestAnimationFrame; resolves when done. */
export function tween(
  durationMilliseconds: number,
  easing: Easing,
  onUpdate: (eased: number) => void,
): Promise<void> {
  if (reducedMotion() || durationMilliseconds <= 0) {
    onUpdate(1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const start = performance.now();
    const frame = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMilliseconds);
      onUpdate(easing(progress));
      if (progress < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}

/** The CSS form of the same curves, for transitions written in stylesheets or WAAPI. */
export const cssCurves = {
  easeOutQuint: "cubic-bezier(0.23, 1, 0.32, 1)",
  almostLinear: "cubic-bezier(0.5, 0.5, 0.75, 1)",
  quick: "cubic-bezier(0.15, 0, 0.1, 1)",
  hyprfocus: "cubic-bezier(0.75, 0, 0.25, 1)",
};
