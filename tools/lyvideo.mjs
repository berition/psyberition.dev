import { chromium } from "playwright-core";
import { readdirSync, renameSync, mkdirSync, rmSync } from "node:fs";
const out = "/workspace/psyberition-dev/previews/";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const kind of ["canvas", "css"]) {
  const dir = out + "ly-video-raw/";
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  await page.goto("http://localhost:4173/?ly=" + kind);
  await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1", JSON.stringify({ hasBooted: true })));
  await page.goto("http://localhost:4173/?ly=" + kind);
  await page.waitForSelector(".ly");
  await new Promise((r) => setTimeout(r, 6500));
  await context.close();
  const file = readdirSync(dir).find((name) => name.endsWith(".webm"));
  renameSync(dir + file, out + `ly-${kind}.webm`);
  rmSync(dir, { recursive: true });
}
await browser.close();
