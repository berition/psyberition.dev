// ─── Preview screenshots and videos ─────────────────────────────────────────────────────────
// Usage: npm run preview (port 4173) in one shell, then: node tools/shots.mjs [only]

import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const origin = process.env.SITE ?? "http://localhost:4173";
const output = new URL("../../previews/", import.meta.url).pathname;
const only = process.argv[2] ?? "";
mkdirSync(output, { recursive: true });

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const problems = [];
const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function newPage(options = {}) {
  const context = await browser.newContext({ deviceScaleFactor: 1, ...options });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return { context, page };
}
const shot = (page, name, options = {}) =>
  page.screenshot({ path: `${output}${name}.png`, ...options });

async function desktopRun(width, height, prefix, fullBoot) {
  const { context, page } = await newPage({ viewport: { width, height } });
  await page.goto(origin + "/");
  if (fullBoot) {
    await page.waitForSelector(".limine", { timeout: 8000 });
    await pause(400);
    await shot(page, `${prefix}-1-limine`);
    await page.waitForSelector(".bootlog", { timeout: 8000 });
    await pause(700);
    await shot(page, `${prefix}-2-bootlog`);
  }
  await page.waitForSelector(".ly", { timeout: 15000 });
  await pause(900);
  await shot(page, `${prefix}-3-ly`);
  await page.keyboard.press("Enter");
  await page.waitForSelector(".desktop:not([hidden])", { timeout: 8000 });
  await pause(2600);
  await shot(page, `${prefix}-4-tiling`);
  return { context, page };
}

if (!only || only === "desktop") {
  const { context, page } = await desktopRun(1920, 1080, "1920", true);
  await page.keyboard.press("Alt+d");
  await pause(500);
  await shot(page, "1920-5-rofi");
  await page.keyboard.type("arc");
  await page.keyboard.press("Enter");
  await pause(1600);
  await shot(page, "1920-6-arcessa-tiled");
  await page.keyboard.press("Alt+Enter");
  await pause(900);
  for (const command of ["cd projects/demiArch", "git log --oneline", "ls"]) {
    await page.keyboard.type(command);
    await page.keyboard.press("Enter");
    await pause(1500);
  }
  await shot(page, "1920-7-terminal");
  await page.keyboard.press("Alt+m");
  await pause(1500);
  await shot(page, "1920-8-standard");
  await page.keyboard.press("Alt+b");
  await pause(2500);
  await shot(page, "1920-9-matugen");
  await page.keyboard.press("Alt+/");
  await pause(900);
  await shot(page, "1920-10-keys");
  console.log(await page.evaluate(() => [...document.querySelectorAll(".window")].map((node) =>
    `${node.querySelector(".hyprbar-title")?.textContent}:${node.style.zIndex}:` +
    `${node.className}:${getComputedStyle(node).opacity}`).join(" | ")));
  await context.close();
}

if (!only || only === "laptop") {
  const { context, page } = await newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => {
    if (!localStorage.getItem("psyberition.preferences.v1")) {
      localStorage.setItem("psyberition.preferences.v1", JSON.stringify({ hasBooted: true }));
    }
  });
  await context.close();
  const run = await desktopRun(1280, 800, "1280", false);
  await run.context.close();
}

if (!only || only === "og") {
  const { context, page } = await newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(origin + "/?desktop");
  await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1",
    JSON.stringify({ hasBooted: true, skipToDesktop: true })));
  await page.goto(origin + "/");
  await page.waitForSelector(".desktop:not([hidden])", { timeout: 8000 });
  await page.addStyleTag({ content: ".dynamic-cursor { display: none !important; }" });
  await pause(8500);
  await shot(page, "og");
  await context.close();
}

if (!only || only === "phone") {
  const { context, page } = await newPage({
    viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  });
  await page.goto(origin + "/");
  await page.waitForSelector(".arcessa-grid", { timeout: 8000 });
  await pause(800);
  await shot(page, "phone-1-home");
  await page.tap('[data-tile="arcessa"]');
  await pause(1200);
  await shot(page, "phone-2-arcessa");
  await page.goBack();
  await pause(600);
  await page.tap('[data-tile="terminal"]');
  await pause(1500);
  await shot(page, "phone-3-terminal");
  await context.close();
}

if (!only || only === "nojs") {
  const { context, page } = await newPage({
    viewport: { width: 1280, height: 800 }, javaScriptEnabled: false,
  });
  await page.goto(origin + "/");
  await pause(500);
  await shot(page, "nojs-home", { fullPage: true });
  await page.goto(origin + "/demiarch/");
  await pause(300);
  await shot(page, "nojs-demiarch", { fullPage: true });
  await context.close();
}

if (!only || only === "video") {
  const { context, page } = await newPage({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: output + "video-raw/", size: { width: 1280, height: 800 } },
  });
  await page.goto(origin + "/");
  await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1",
    JSON.stringify({ hasBooted: true, skipToDesktop: true, mode: "standard" })));
  await page.goto(origin + "/");
  await page.waitForSelector(".desktop:not([hidden])", { timeout: 8000 });
  await pause(2200);
  const bar = page.locator(".window.active .hyprbar").first();
  const box = await bar.boundingBox();
  if (box) {
    const startX = box.x + box.width / 2;
    const startY = box.y + 14;
    await page.mouse.move(startX, startY);
    await pause(300);
    await page.mouse.down();
    const path = [[260, 60], [-220, 140], [180, -40], [-40, 20]];
    let [currentX, currentY] = [startX, startY];
    for (const [deltaX, deltaY] of path) {
      await page.mouse.move(currentX + deltaX, currentY + deltaY, { steps: 14 });
      currentX += deltaX;
      currentY += deltaY;
    }
    await page.mouse.up();
    await pause(1500);
  } else problems.push("video: no hyprbar found");
  await page.keyboard.press("Alt+m");
  await pause(1400);
  for (let index = 0; index < 3; index += 1) {
    await page.keyboard.press("Alt+Enter");
    await pause(900);
  }
  for (const key of ["Alt+h", "Alt+l", "Alt+k", "Alt+Shift+h"]) {
    await page.keyboard.press(key);
    await pause(600);
  }
  await page.keyboard.press("Alt+Shift+2");
  await pause(800);
  await page.keyboard.press("Alt+Shift+1");
  await pause(1200);
  await context.close();
}

await browser.close();
console.log(problems.length ? problems.join("\n") : "no page errors");
