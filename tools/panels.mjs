import { chromium } from "playwright-core";
const out = "/workspace/psyberition-dev/previews/";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const problems = [];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function open(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto("http://localhost:4173/");
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1",
    JSON.stringify({ hasBooted: true })));
  await page.goto("http://localhost:4173/");
  await page.waitForSelector(".ly");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".desktop:not([hidden])");
  await pause(2800);
  return { context, page };
}
const state = (page) => page.evaluate(() => ({
  active: [...document.querySelectorAll(".waybar-workspace.active")].map((n) => n.textContent),
  windows: [...document.querySelectorAll(".window")].map((n) =>
    `${n.querySelector(".hyprbar-title")?.textContent} z=${n.style.zIndex || "auto"} ` +
    `${n.className} ws=${n.closest(".workspace")?.dataset.workspace}`),
  panels: [...document.querySelectorAll(".waybar-panel")].map((n) =>
    `${n.className} ${Math.round(n.getBoundingClientRect().width)}x` +
    `${Math.round(n.getBoundingClientRect().height)}`),
}));
const tiling = await open(1920, 1080);
await tiling.page.screenshot({ path: out + "1920-4-tiling.png" });
console.log("tiling", JSON.stringify(await state(tiling.page), null, 1));
await tiling.page.keyboard.press("Alt+m");
await pause(1600);
await tiling.page.keyboard.press("Alt+/");
await pause(1200);
await tiling.page.screenshot({ path: out + "1920-8-standard.png" });
console.log("standard+keys", JSON.stringify(await state(tiling.page), null, 1));
await tiling.context.close();

const laptop = await open(1280, 800);
await laptop.page.screenshot({ path: out + "panels-closeup-top.png",
  clip: { x: 0, y: 0, width: 1280, height: 60 } });
await laptop.page.screenshot({ path: out + "panels-closeup-bottom.png",
  clip: { x: 0, y: 740, width: 1280, height: 60 } });
await laptop.page.screenshot({ path: out + "1280-4-tiling.png" });
await laptop.context.close();
await browser.close();
console.log(problems.length ? problems.join("\n") : "no page errors");
