import { chromium } from "playwright-core";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto("http://localhost:4173/");
await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1", JSON.stringify({ hasBooted: true })));
await page.goto("http://localhost:4173/");
await page.waitForSelector(".ly");
await page.keyboard.press("Enter");
await page.waitForSelector(".desktop:not([hidden])");
await pause(2500);
const state = () => page.evaluate(() => {
  const center = document.querySelector(".swaync-center");
  const popups = document.querySelector(".swaync-popups");
  const probe = (x, y) => { const e = document.elementFromPoint(x, y); return e ? (e.className.baseVal ?? e.className) : "none"; };
  return {
    centerHidden: center.hidden, popups: popups.children.length,
    popupPE: getComputedStyle(popups).pointerEvents,
    atPopupSpot: probe(1700, 90), atRight: probe(1700, 600), atCenter: probe(960, 540),
  };
});
console.log("start", JSON.stringify(await state()));
const bell = page.locator(".panel-tray .waybar-notifications");
await bell.click(); await pause(600);
console.log("bell open", JSON.stringify(await state()));
await page.screenshot({ path: "/tmp/notif-open.png" });
await bell.click(); await pause(600);
console.log("bell again", JSON.stringify(await state()));
await bell.click(); await pause(600);
await page.keyboard.press("Escape"); await pause(400);
console.log("escape", JSON.stringify(await state()));
await bell.click(); await pause(600);
await page.mouse.click(600, 600); await pause(400);
console.log("outside", JSON.stringify(await state()));
await page.screenshot({ path: "/tmp/notif-after.png" });
// popup close
await page.keyboard.press("Alt+n"); await pause(300);
await page.evaluate(() => document.querySelector(".swaync-clear")?.click());
await page.keyboard.press("Escape");
await page.keyboard.press("Alt+m"); await pause(500);
await page.keyboard.press("Alt+m"); await pause(3000);
console.log("mode notify", JSON.stringify(await state()));
const close = page.locator(".swaync-popups .swaync-close").first();
if (await close.count()) { await close.click(); await pause(500); }
console.log("popup X", JSON.stringify(await state()));
await browser.close();
