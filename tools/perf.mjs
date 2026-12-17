// Idle cost of the ly screen, the tiling desktop and standard mode.
// Usage: node tools/perf.mjs [label]   (preview server on port 4173)
import { chromium } from "playwright-core";

const label = process.argv[2] ?? "run";
const query = process.argv[3] ?? "";
const seconds = 6;
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function measure(page, name) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.evaluate(() => {
    window.__frames = 0;
    window.__counting = true;
    const tick = () => {
      if (!window.__counting) return;
      window.__frames += 1;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const read = async () =>
    Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const before = await read();
  const start = Date.now();
  await pause(seconds * 1000);
  const after = await read();
  const elapsed = (Date.now() - start) / 1000;
  const frames = await page.evaluate(() => {
    window.__counting = false;
    return window.__frames;
  });
  const animations = await page.evaluate(() =>
    document.getAnimations().filter((a) => a.playState === "running").length,
  );
  const per = (key) => (((after[key] ?? 0) - (before[key] ?? 0)) / elapsed) * 1000;
  console.log(
    `${label} ${name}: task ${per("TaskDuration").toFixed(1)} ms/s, script ` +
      `${per("ScriptDuration").toFixed(1)} ms/s, style ${per("RecalcStyleDuration").toFixed(1)} ms/s, ` +
      `layout ${per("LayoutDuration").toFixed(1)} ms/s, raf ticks ${(frames / elapsed).toFixed(0)}/s, ` +
      `running CSS animations ${animations}`,
  );
}

async function login(mode) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.goto("http://localhost:4173/" + query);
  await page.evaluate(
    (desktopMode) =>
      localStorage.setItem(
        "psyberition.preferences.v1",
        JSON.stringify({ hasBooted: true, mode: desktopMode }),
      ),
    mode,
  );
  await page.goto("http://localhost:4173/" + query);
  await page.waitForSelector(".ly");
  return { context, page };
}

{
  const { context, page } = await login("tiling");
  await pause(1500);
  await measure(page, "ly");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".desktop:not([hidden])");
  await pause(9000);
  if (process.argv[4] !== "ly") await measure(page, "tiling-idle");
  await page.keyboard.press("Alt+m");
  await pause(7000);
  if (process.argv[4] !== "ly") await measure(page, "standard-idle");
  await context.close();
}
await browser.close();
