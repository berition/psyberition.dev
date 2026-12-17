import { chromium } from "playwright-core";
const tag = process.argv[2] ?? "d2";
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
await page.evaluate(() => {
  const dot = document.createElement("div");
  dot.id = "probe-dot";
  dot.style.cssText = "position:fixed;width:10px;height:10px;border-radius:50%;background:#0f0;z-index:99999;pointer-events:none;margin:-5px 0 0 -5px";
  document.body.append(dot);
  addEventListener("pointermove", (e) => { dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; }, true);
});
const rect = () => page.evaluate(() => { const r = document.querySelector(".window.active").getBoundingClientRect(); return [r.x, r.y].map(v => +v.toFixed(1)); });
const bar = await page.locator(".window.active .hyprbar").first().boundingBox();
const grab = { x: bar.x + bar.width * 0.3, y: bar.y + 14 };
const r0 = await rect();
const off = [grab.x - r0[0], grab.y - r0[1]];
await page.mouse.move(grab.x, grab.y); await pause(300);
await page.mouse.down();
await pause(40);
await page.screenshot({ path: `/tmp/${tag}-down.png` });
// fast flick
const pts = [[grab.x + 200, grab.y + 120], [grab.x + 420, grab.y + 40], [grab.x + 150, grab.y + 260]];
let i = 0;
for (const [x, y] of pts) {
  await page.mouse.move(x, y, { steps: 2 });
  await pause(60);
  const r = await rect();
  console.log("flick", x, y, "window", r, "grab offset now", (x - r[0]).toFixed(1), (y - r[1]).toFixed(1), "orig", off.map(v=>v.toFixed(1)));
  await page.screenshot({ path: `/tmp/${tag}-flick${++i}.png` });
}
// drag to bottom edge / panels
await page.mouse.move(700, 790, { steps: 6 }); await pause(200);
console.log("bottom edge window", await rect(), "pointer 700 790 offset", off.map(v=>v.toFixed(1)));
await page.screenshot({ path: `/tmp/${tag}-edge.png` });
await page.mouse.move(640, 400, { steps: 6 }); await pause(100);
const before = await rect();
await page.mouse.up();
await page.screenshot({ path: `/tmp/${tag}-up0.png` });
await pause(80); await page.screenshot({ path: `/tmp/${tag}-up80.png` });
await pause(1500);
console.log("release", before, "settled", await rect(), await page.evaluate(() => document.querySelector(".window.active").className + " " + (document.querySelector(".wobble-canvas")?.className)));
await page.screenshot({ path: `/tmp/${tag}-settled.png` });
await browser.close();
