import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

// ─── Static content includes ─────────────────────────────────────────────────────────────────
// Each page's crawlable HTML is assembled from content/*.html at build time, so the static
// pages and the desktop's windows share one copy of the words (the app imports them ?raw).

const siteRoot = fileURLToPath(new URL(".", import.meta.url));

function htmlIncludes(): Plugin {
  const includePattern = /<!--\s*include:([\w-]+)\s*-->/g;
  return {
    name: "html-includes",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html.replace(includePattern, (_match, name: string) =>
          readFileSync(`${siteRoot}content/${name}.html`, "utf8"),
        );
      },
    },
  };
}

export default defineConfig({
  plugins: [htmlIncludes()],
  build: {
    target: "es2022",
    cssCodeSplit: true,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        main: `${siteRoot}index.html`,
        arcessa: `${siteRoot}arcessa/index.html`,
        demiarch: `${siteRoot}demiarch/index.html`,
      },
    },
  },
});
