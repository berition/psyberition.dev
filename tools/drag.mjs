import { chromium } from "playwright-core";
const tag = process.argv[2] ?? "drag";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto("http://localhost:4173/");
await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1",
  JSON.stringify({ hasBooted: true, skipToDesktop: true, mode: "standard" })));
await page.goto("http://localhost:4173/");
await page.waitForSelector(".desktop:not([hidden])");
await pause(2500);
const info = () => page.evaluate(() => {
  const w = document.querySelector(".window.active");
  const r = w.getBoundingClientRect();
  const canvas = document.querySelector(".wobble-canvas");
  return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), cls: w.className,
    canvas: canvas ? canvas.className : "none",
    transform: w.style.transform, inline: w.getAttribute("style") };
});
const bar = await page.locator(".window.active .hyprbar").first().boundingBox();
console.log("bar", JSON.stringify(bar));
const grab = { x: bar.x + bar.width * 0.3, y: bar.y + 14 };
await page.mouse.move(grab.x, grab.y);
await pause(400);
const start = await info();
console.log("start", JSON.stringify(start));
await page.mouse.down();
await pause(300);
const speeds = [["slow", 40, 12], ["medium", 16, 6], ["fast", 4, 1]];
let [cx, cy] = [grab.x, grab.y];
const dir = [[300, 150], [-500, 100], [250, -200]];
let shot = 0;
for (let s = 0; s < speeds.length; s++) {
  const [name, steps, delay] = speeds[s];
  const [dx, dy] = dir[s];
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(cx + dx / steps, cy + dy / steps);
    cx += dx / steps; cy += dy / steps;
    await pause(delay);
    if (i === Math.floor(steps / 2)) {
      const now = await info();
      console.log(name, "pointer", cx.toFixed(1), cy.toFixed(1), "expected window",
        (start.x + cx - grab.x).toFixed(1), (start.y + cy - grab.y).toFixed(1), "actual", now.x, now.y, now.cls, now.canvas);
      await page.screenshot({ path: `/tmp/${tag}-${++shot}-${name}.png` });
    }
  }
}
await page.screenshot({ path: `/tmp/${tag}-release-before.png` });
await page.mouse.up();
for (const t of [30, 150, 600, 1500]) { await pause(t); console.log("after up", t, JSON.stringify(await info())); }
await page.screenshot({ path: `/tmp/${tag}-settled.png` });
await browser.close();
