// ─── Window snapshots ────────────────────────────────────────────────────────────────────────
// A browser cannot hand a page element to WebGL directly, so a window is rebuilt inside an SVG
// foreignObject: the element is cloned inside copies of its ancestors (so every selector still
// matches), the page's own stylesheets and fonts are embedded, scroll positions and form
// values are carried over, and the SVG is decoded as an image.

let cssCache: { ruleCount: number; text: Promise<string> } | null = null;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

const fontDataUrls = new Map<string, Promise<string>>();

async function inlineUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  let pending = fontDataUrls.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => response.blob())
      .then(blobToDataUrl)
      .catch(() => url);
    fontDataUrls.set(url, pending);
  }
  return pending;
}

function allRules(): CSSRule[] {
  const rules: CSSRule[] = [];
  for (const sheet of document.styleSheets) {
    try {
      rules.push(...sheet.cssRules);
    } catch {
      // Cross-origin sheets cannot be read; the site has none.
    }
  }
  return rules;
}

async function stylesheetText(): Promise<string> {
  const rules = allRules();
  if (cssCache && cssCache.ruleCount === rules.length) return cssCache.text;
  const text = (async () => {
    const parts: string[] = [];
    for (const rule of rules) {
      let ruleText = rule.cssText;
      if (rule instanceof CSSFontFaceRule) {
        const urls = [...ruleText.matchAll(/url\("?([^")]+)"?\)/g)];
        for (const match of urls) {
          const original = match[1];
          if (!original) continue;
          const absolute = new URL(original, location.href).href;
          ruleText = ruleText.replace(original, await inlineUrl(absolute));
        }
      }
      parts.push(ruleText);
    }
    return parts.join("\n");
  })();
  cssCache = { ruleCount: rules.length, text };
  return text;
}

async function inlineImages(clone: HTMLElement): Promise<void> {
  const images = [...clone.querySelectorAll("img")];
  await Promise.all(
    images.map(async (image) => {
      const source = image.getAttribute("src");
      if (!source) return;
      image.setAttribute("src", await inlineUrl(new URL(source, location.href).href));
      image.removeAttribute("srcset");
      image.removeAttribute("loading");
    }),
  );
}

/** Carries scroll offsets, input values and canvases from the live tree to the clone. */
function carryLiveState(live: HTMLElement, clone: HTMLElement): void {
  const liveNodes = [live, ...live.querySelectorAll<HTMLElement>("*")];
  const cloneNodes = [clone, ...clone.querySelectorAll<HTMLElement>("*")];
  liveNodes.forEach((liveNode, index) => {
    const cloneNode = cloneNodes[index];
    if (!cloneNode) return;
    if (liveNode instanceof HTMLInputElement && cloneNode instanceof HTMLInputElement) {
      cloneNode.setAttribute("value", liveNode.value);
    }
    if (liveNode instanceof HTMLCanvasElement) {
      const image = document.createElement("img");
      image.src = liveNode.toDataURL();
      image.className = liveNode.className;
      image.style.cssText = liveNode.style.cssText;
      cloneNode.replaceWith(image);
      return;
    }
    if (liveNode.scrollTop > 0 || liveNode.scrollLeft > 0) {
      const shifter = document.createElement("div");
      shifter.style.transform =
        `translate(${-liveNode.scrollLeft}px, ${-liveNode.scrollTop}px)`;
      shifter.append(...cloneNode.childNodes);
      cloneNode.append(shifter);
      cloneNode.style.overflow = "hidden";
    }
  });
}

function ancestorShells(target: HTMLElement): { outer: HTMLElement; inner: HTMLElement } {
  const chain: HTMLElement[] = [];
  let current = target.parentElement;
  while (current && current !== document.documentElement) {
    chain.unshift(current);
    current = current.parentElement;
  }
  const outer = document.createElement("div");
  // Set through CSSOM rather than a style attribute, which the Content-Security-Policy
  // blocks as an inline style.
  outer.style.cssText = document.documentElement.getAttribute("style") ?? "";
  outer.style.width = "100%";
  outer.style.height = "100%";
  let inner: HTMLElement = outer;
  for (const ancestor of chain) {
    const shell =
      ancestor === document.body
        ? document.createElement("div")
        : (ancestor.cloneNode(false) as HTMLElement);
    if (ancestor === document.body) shell.className = ancestor.className;
    shell.removeAttribute("id");
    shell.style.cssText +=
      ";position:absolute;inset:0;width:100%;height:100%;" +
      "transform:none;opacity:1;overflow:visible;";
    shell.hidden = false;
    inner.append(shell);
    inner = shell;
  }
  return { outer, inner };
}

export interface Snapshot {
  image: HTMLImageElement;
  width: number;
  height: number;
}

export async function snapshotElement(target: HTMLElement): Promise<Snapshot> {
  const width = Math.round(target.offsetWidth);
  const height = Math.round(target.offsetHeight);
  const clone = target.cloneNode(true) as HTMLElement;
  carryLiveState(target, clone);
  clone.style.transform = "none";
  clone.style.left = "0px";
  clone.style.top = "0px";
  clone.style.opacity = "1";
  clone.style.visibility = "visible";
  clone.classList.remove("wobbling");
  await inlineImages(clone);
  const { outer, inner } = ancestorShells(target);
  inner.append(clone);
  const css = await stylesheetText();
  const style = document.createElement("style");
  style.textContent = css;
  outer.prepend(style);
  outer.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  const markup = new XMLSerializer().serializeToString(outer);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject x="0" y="0" width="100%" height="100%">${markup}</foreignObject></svg>`;
  const image = new Image(width, height);
  image.decoding = "async";
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  return { image, width, height };
}
