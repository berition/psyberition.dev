import { snapshotElement } from "./snapshot";
import type { Rect } from "./types";

// ─── Wobbly windows ──────────────────────────────────────────────────────────────────────────
// Hyprland 0.57's built-in wobble, as demiArch's visuals.lua sets it:
//   wobble = { enabled = true, intensity = 0.8, stiffness = 300, damping = 30, mesh = 20 }
// While a floating window is dragged, a snapshot of it is drawn on a 20 x 20 WebGL mesh. Every
// mesh point is a damped spring pulled toward where it would be on a rigid window; points far
// from the grabbed spot are softer, so the window bends and jiggles behind the pointer. When
// the springs settle, the live window comes back.

export const wobbleSettings = { intensity: 0.8, stiffness: 300, damping: 30, mesh: 20 };

const vertexSource = `
attribute vec2 position;
attribute vec2 texcoord;
uniform vec2 viewport;
varying vec2 uv;
void main() {
  vec2 clip = position / viewport * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  uv = texcoord;
}`;

const fragmentSource = `
precision mediump float;
uniform sampler2D image;
varying vec2 uv;
void main() {
  gl_FragColor = texture2D(image, uv);
}`;

interface WobbleState {
  element: HTMLElement;
  rect: Rect;
  positions: Float32Array;
  velocities: Float32Array;
  stiffness: Float32Array;
  damping: Float32Array;
  pinnedIndex: number;
  pinned: boolean;
  ready: boolean;
  token: number;
}

interface CachedSnapshot {
  version: number;
  width: number;
  height: number;
  canvas: Promise<HTMLCanvasElement>;
}

export class WobbleRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext | null;
  private program: WebGLProgram | null = null;
  private positionBuffer: WebGLBuffer | null = null;
  private texcoordBuffer: WebGLBuffer | null = null;
  private indexBuffer: WebGLBuffer | null = null;
  private texture: WebGLTexture | null = null;
  private indexCount = 0;
  private readonly side = wobbleSettings.mesh + 1;
  private readonly cache = new WeakMap<HTMLElement, CachedSnapshot>();
  private readonly versions = new WeakMap<HTMLElement, number>();
  private readonly observed = new WeakSet<HTMLElement>();
  private state: WobbleState | null = null;
  private token = 0;
  private frameHandle = 0;
  private lastFrame = 0;

  constructor(container: HTMLElement) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "wobble-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    container.append(this.canvas);
    this.gl = this.canvas.getContext("webgl", { premultipliedAlpha: true, antialias: true });
    if (this.gl) this.setupGl(this.gl);
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  get available(): boolean {
    return this.gl !== null;
  }

  private resize(): void {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(innerWidth * ratio);
    this.canvas.height = Math.round(innerHeight * ratio);
  }

  private setupGl(gl: WebGLRenderingContext): void {
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram();
    const vertex = compile(gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
    if (!program || !vertex || !fragment) return;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    this.program = program;

    const side = this.side;
    const texcoords = new Float32Array(side * side * 2);
    for (let row = 0; row < side; row += 1) {
      for (let column = 0; column < side; column += 1) {
        const index = (row * side + column) * 2;
        texcoords[index] = column / (side - 1);
        texcoords[index + 1] = row / (side - 1);
      }
    }
    const indices: number[] = [];
    for (let row = 0; row < side - 1; row += 1) {
      for (let column = 0; column < side - 1; column += 1) {
        const topLeft = row * side + column;
        indices.push(
          topLeft,
          topLeft + 1,
          topLeft + side,
          topLeft + 1,
          topLeft + side + 1,
          topLeft + side,
        );
      }
    }
    this.indexCount = indices.length;
    this.texcoordBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.texcoordBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, texcoords, gl.STATIC_DRAW);
    this.positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, side * side * 2 * 4, gl.DYNAMIC_DRAW);
    this.indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  // ─── Snapshots ─────────────────────────────────────────────────────────────────────────────

  private watch(element: HTMLElement): void {
    if (this.observed.has(element)) return;
    this.observed.add(element);
    this.versions.set(element, 0);
    new MutationObserver(() => {
      this.versions.set(element, (this.versions.get(element) ?? 0) + 1);
    }).observe(element.querySelector(".window-frame") ?? element, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  }

  /** Takes (or reuses) a snapshot; called early, when the pointer reaches a title bar. */
  prepare(element: HTMLElement): Promise<void> {
    return this.snapshotCanvas(element).then(
      () => undefined,
      () => undefined,
    );
  }

  private snapshotCanvas(element: HTMLElement): Promise<HTMLCanvasElement> {
    this.watch(element);
    const version = this.versions.get(element) ?? 0;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const cached = this.cache.get(element);
    if (
      cached &&
      cached.version === version &&
      cached.width === width &&
      cached.height === height
    ) {
      return cached.canvas;
    }
    const canvas = snapshotElement(element).then((snapshot) => {
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const raster = document.createElement("canvas");
      raster.width = Math.round(snapshot.width * ratio);
      raster.height = Math.round(snapshot.height * ratio);
      raster.getContext("2d")?.drawImage(snapshot.image, 0, 0, raster.width, raster.height);
      return raster;
    });
    this.cache.set(element, { version, width, height, canvas });
    return canvas;
  }

  // ─── Dragging ──────────────────────────────────────────────────────────────────────────────

  begin(element: HTMLElement, rect: Rect, pointer: { x: number; y: number }): void {
    if (!this.gl || !this.program) return;
    if (this.state) this.finish(this.state);
    this.token += 1;
    const token = this.token;
    const side = this.side;
    const count = side * side;
    const grabU = Math.min(1, Math.max(0, (pointer.x - rect.x) / rect.width));
    const grabV = Math.min(1, Math.max(0, (pointer.y - rect.y) / rect.height));
    const stiffness = new Float32Array(count);
    const damping = new Float32Array(count);
    const { intensity } = wobbleSettings;
    const reach = Math.max(rect.width, rect.height);
    let pinnedIndex = 0;
    let closest = Infinity;
    for (let row = 0; row < side; row += 1) {
      for (let column = 0; column < side; column += 1) {
        const index = row * side + column;
        const deltaX = (column / (side - 1) - grabU) * rect.width;
        const deltaY = (row / (side - 1) - grabV) * rect.height;
        const distance = Math.hypot(deltaX, deltaY) / reach;
        if (distance < closest) {
          closest = distance;
          pinnedIndex = index;
        }
        const softness = 1 / (1 + 6 * intensity * distance * distance);
        stiffness[index] = wobbleSettings.stiffness * softness;
        damping[index] = wobbleSettings.damping * Math.sqrt(softness) * (1 - 0.5 * intensity);
      }
    }
    const state: WobbleState = {
      element,
      rect,
      positions: new Float32Array(count * 2),
      velocities: new Float32Array(count * 2),
      stiffness,
      damping,
      pinnedIndex,
      pinned: true,
      ready: false,
      token,
    };
    this.state = state;
    void this.snapshotCanvas(element)
      .then((raster) => {
        if (this.state !== state || state.token !== this.token) return;
        const gl = this.gl;
        if (!gl) return;
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, raster);
        this.fillRigid(state);
        state.ready = true;
        element.classList.add("wobbling");
        this.canvas.classList.add("visible");
        this.draw(state);
        this.startLoop();
      })
      .catch(() => {
        if (this.state === state) this.state = null;
      });
  }

  move(rect: Rect): void {
    if (this.state) this.state.rect = rect;
  }

  release(): void {
    const state = this.state;
    if (!state) return;
    state.pinned = false;
    if (!state.ready) this.state = null;
  }

  private fillRigid(state: WobbleState): void {
    const side = this.side;
    for (let row = 0; row < side; row += 1) {
      for (let column = 0; column < side; column += 1) {
        const index = (row * side + column) * 2;
        state.positions[index] = state.rect.x + (column / (side - 1)) * state.rect.width;
        state.positions[index + 1] = state.rect.y + (row / (side - 1)) * state.rect.height;
      }
    }
  }

  private startLoop(): void {
    if (this.frameHandle) return;
    this.lastFrame = performance.now();
    const frame = (now: number) => {
      const state = this.state;
      if (!state) {
        this.frameHandle = 0;
        return;
      }
      const elapsed = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      const settled = this.simulate(state, elapsed);
      this.draw(state);
      if (settled && !state.pinned) {
        this.finish(state);
        this.frameHandle = 0;
        return;
      }
      this.frameHandle = requestAnimationFrame(frame);
    };
    this.frameHandle = requestAnimationFrame(frame);
  }

  /** Semi-implicit Euler in fixed 1/240 s steps; returns true once everything is at rest. */
  private simulate(state: WobbleState, elapsed: number): boolean {
    const side = this.side;
    const step = 1 / 240;
    const steps = Math.max(1, Math.round(elapsed / step));
    const { rect, positions, velocities } = state;
    let largestOffset = 0;
    let largestSpeed = 0;
    for (let iteration = 0; iteration < steps; iteration += 1) {
      for (let row = 0; row < side; row += 1) {
        for (let column = 0; column < side; column += 1) {
          const node = row * side + column;
          const index = node * 2;
          const targetX = rect.x + (column / (side - 1)) * rect.width;
          const targetY = rect.y + (row / (side - 1)) * rect.height;
          if (state.pinned && node === state.pinnedIndex) {
            positions[index] = targetX;
            positions[index + 1] = targetY;
            velocities[index] = 0;
            velocities[index + 1] = 0;
            continue;
          }
          const stiffness = state.stiffness[node] ?? 0;
          const damping = state.damping[node] ?? 0;
          for (let axis = 0; axis < 2; axis += 1) {
            const position = positions[index + axis] ?? 0;
            const velocity = velocities[index + axis] ?? 0;
            const target = axis === 0 ? targetX : targetY;
            const acceleration = stiffness * (target - position) - damping * velocity;
            const nextVelocity = velocity + acceleration * step;
            velocities[index + axis] = nextVelocity;
            positions[index + axis] = position + nextVelocity * step;
            if (iteration === steps - 1) {
              largestOffset = Math.max(largestOffset, Math.abs(target - position));
              largestSpeed = Math.max(largestSpeed, Math.abs(nextVelocity));
            }
          }
        }
      }
    }
    return largestOffset < 0.25 && largestSpeed < 4;
  }

  private draw(state: WobbleState): void {
    const gl = this.gl;
    if (!gl || !this.program) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.program);
    const positionLocation = gl.getAttribLocation(this.program, "position");
    const texcoordLocation = gl.getAttribLocation(this.program, "texcoord");
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, state.positions);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.texcoordBuffer);
    gl.enableVertexAttribArray(texcoordLocation);
    gl.vertexAttribPointer(texcoordLocation, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(gl.getUniformLocation(this.program, "viewport"), innerWidth, innerHeight);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  private finish(state: WobbleState): void {
    state.element.classList.remove("wobbling");
    this.canvas.classList.remove("visible");
    this.gl?.clear(this.gl.COLOR_BUFFER_BIT);
    if (this.state === state) this.state = null;
  }
}
