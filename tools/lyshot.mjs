import { chromium } from "playwright-core";
const query = process.argv[2] ?? "";
const out = process.argv[3] ?? "/tmp/ly.png";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto("http://localhost:4173/" + query);
await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1", JSON.stringify({ hasBooted: true })));
await page.goto("http://localhost:4173/" + query);
await page.waitForSelector(".ly");
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: out });
await browser.close();
