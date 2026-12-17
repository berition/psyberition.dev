import { chromium } from "playwright-core";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto("http://localhost:4173/");
await page.evaluate(() => localStorage.setItem("psyberition.preferences.v1", JSON.stringify({ hasBooted: true })));
await page.goto("http://localhost:4173/");
await page.waitForSelector(".ly");
const cdp = await page.context().newCDPSession(page);
await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
await cdp.send("Profiler.start");
await new Promise((r) => setTimeout(r, 5000));
const { profile } = await cdp.send("Profiler.stop");
const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
const hits = new Map();
for (const id of profile.samples) {
  const n = nodes.get(id);
  const key = (n.callFrame.functionName || "(anon)") + " " + n.callFrame.url.split("/").pop() + ":" + n.callFrame.lineNumber;
  hits.set(key, (hits.get(key) ?? 0) + 1);
}
const total = profile.samples.length;
for (const [k, v] of [...hits].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log((100 * v / total).toFixed(1) + "%", k);
console.log("samples", total, "canvas", await page.evaluate(() => { const c = document.querySelector(".ly-canvas"); return c.width + "x" + c.height; }));
await browser.close();
