// ─── DOM helpers ─────────────────────────────────────────────────────────────────────────────

export interface ElementOptions {
  className?: string;
  text?: string;
  html?: string;
  attributes?: Record<string, string>;
  children?: (Node | string | null | undefined | false)[];
}

export function element<TagName extends keyof HTMLElementTagNameMap>(
  tagName: TagName,
  options: ElementOptions = {},
): HTMLElementTagNameMap[TagName] {
  const created = document.createElement(tagName);
  if (options.className) created.className = options.className;
  if (options.text !== undefined) created.textContent = options.text;
  if (options.html !== undefined) created.innerHTML = options.html;
  for (const [name, value] of Object.entries(options.attributes ?? {})) {
    created.setAttribute(name, value);
  }
  for (const child of options.children ?? []) {
    if (child === null || child === undefined || child === false) continue;
    created.append(child);
  }
  return created;
}

export function fragmentFromHtml(markup: string): DocumentFragment {
  const template = document.createElement("template");
  template.innerHTML = markup.trim();
  return template.content;
}

export function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] ?? character,
  );
}

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function nextFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

export function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Copies text, falling back to a hidden textarea where the async clipboard is missing. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const scratch = element("textarea", { attributes: { "aria-hidden": "true" } });
    scratch.value = text;
    scratch.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.append(scratch);
    scratch.select();
    const copied = document.execCommand("copy");
    scratch.remove();
    return copied;
  }
}

/** Adds copy buttons to every [data-copy] command block inside a container. */
export function enhanceCopyBlocks(container: ParentNode): void {
  for (const block of container.querySelectorAll<HTMLElement>("[data-copy]")) {
    if (block.querySelector(".copy-button")) continue;
    const code = block.querySelector("code");
    if (!code) continue;
    const button = element("button", {
      className: "copy-button",
      text: "copy",
      attributes: { type: "button", "aria-label": "Copy command" },
    });
    button.addEventListener("click", async () => {
      const copied = await copyText(code.textContent ?? "");
      button.textContent = copied ? "copied" : "press Ctrl+C";
      setTimeout(() => (button.textContent = "copy"), 1600);
    });
    block.append(button);
  }
}
