import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto("http://localhost:4173/?ly=canvas");
await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1", JSON.stringify({ hasBooted: true })));
await page.goto("http://localhost:4173/?ly=canvas");
await page.waitForSelector(".ly-canvas");
await new Promise((r) => setTimeout(r, 1200));
for (let index = 0; index < 3; index += 1) {
  const data = await page.evaluate(() => {
    const source = document.querySelector(".ly-canvas");
    const full = document.createElement("canvas");
    full.width = 1920; full.height = 1080;
    const context = full.getContext("2d");
    context.imageSmoothingEnabled = false;
    context.drawImage(source, 0, 0, 1920, 1080);
    return full.toDataURL("image/webp", 0.9);
  });
  writeFileSync(`/workspace/psyberition-dev/ly-frame-${index}.webp`, Buffer.from(data.split(",")[1], "base64"));
  await new Promise((r) => setTimeout(r, 3500));
}
await browser.close();
