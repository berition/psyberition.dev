import { chromium } from "playwright-core";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const logs = [];
page.on("console", (message) => logs.push(message.type() + ": " + message.text()));
page.on("pageerror", (error) => logs.push("pageerror: " + error.message));
await page.goto("http://localhost:4173/");
await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1",
  JSON.stringify({ hasBooted: true, skipToDesktop: true, mode: "standard" })));
await page.goto("http://localhost:4173/");
await page.waitForSelector(".desktop:not([hidden])");
await new Promise((resolve) => setTimeout(resolve, 2000));
const box = await page.locator(".window.active .hyprbar").first().boundingBox();
await page.mouse.move(box.x + 100, box.y + 14);
await new Promise((resolve) => setTimeout(resolve, 600));
await page.mouse.down();
const states = [];
for (let step = 0; step < 12; step += 1) {
  await page.mouse.move(box.x + 100 + step * 25, box.y + 14 + step * 8);
  await new Promise((resolve) => setTimeout(resolve, 40));
  states.push(await page.evaluate(() => [
    document.querySelectorAll(".wobble-canvas.visible").length,
    document.querySelectorAll(".window.wobbling").length,
    !!document.querySelector(".wobble-canvas"),
  ].join("/")));
}
await page.screenshot({ path: "/tmp/wobble-mid.png" });
await page.mouse.up();
console.log(states.join(" "));
console.log(logs.slice(0, 10).join("\n"));
await browser.close();
