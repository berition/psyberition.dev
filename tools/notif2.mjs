import { chromium } from "playwright-core";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("http://localhost:4173/");
await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1", JSON.stringify({ hasBooted: true })));
await page.goto("http://localhost:4173/");
await page.waitForSelector(".ly");
await page.keyboard.press("Enter");
await page.waitForSelector(".desktop:not([hidden])");
await pause(2500);
const state = async () => page.evaluate(() => {
  const center = document.querySelector(".swaync-center");
  const popups = [...document.querySelectorAll(".swaync-popups .swaync-notification")];
  const probe = (x, y) => { const e = document.elementFromPoint(x, y); return e ? String(e.className.baseVal ?? e.className).slice(0, 40) : "none"; };
  return { centerOpen: !center.hidden, popups: popups.length, rightSide: probe(1700, 600), middle: probe(960, 540) };
});
const log = async (label) => console.log(label.padEnd(28), JSON.stringify(await state()));
const clickSel = async (sel) => {
  const box = await page.locator(sel).first().boundingBox();
  if (!box) { console.log("missing", sel); return; }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await pause(500);
};
const bell = ".panel-tray .waybar-notifications";
await log("start");
await clickSel(bell); await log("bell opens center");
await page.screenshot({ path: "/workspace/psyberition-dev/previews/notifications-center.png" });
await clickSel(bell); await log("bell again closes");
await clickSel(bell); await page.keyboard.press("Escape"); await pause(400); await log("Escape closes");
await clickSel(bell); await page.mouse.click(700, 600); await pause(400); await log("outside click closes");
await clickSel(bell); await clickSel(".swaync-center-close"); await log("center X closes");
await clickSel(bell); await clickSel(".swaync-clear"); await log("clear all (stays open)");
await page.keyboard.press("Escape"); await pause(300);
// popups
await page.keyboard.press("Alt+m"); await pause(1200);
await log("mode popup shown");
await clickSel(".swaync-popups .swaync-close"); await pause(300); await log("popup X closes");
await page.keyboard.press("Alt+m"); await pause(1200);
await clickSel(".swaync-popups .swaync-summary"); await pause(300); await log("popup click closes");
await page.keyboard.press("Alt+m"); await pause(1200);
await page.keyboard.press("Escape"); await pause(400); await log("popup Escape closes");
await page.mouse.click(1700, 600);
await log("after: clicks reach windows");
console.log(errors.length ? errors.join("\n") : "no page errors");
await browser.close();
