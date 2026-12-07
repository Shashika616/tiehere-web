/**
 * Frames of the entrance at fixed moments, desktop and phone, plus a check
 * that the page is released (scrollable, hero visible, no overflow) after it.
 *
 *   npm run build && npm run start   # in another terminal
 *   node scripts/shoot-entrance.mjs [--theme light]
 *
 * Writes PNGs to .shots/entrance/. Dev-only; not part of the build.
 */
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.SHOOT_URL || "http://localhost:4321/";
const theme = process.argv.includes("--theme") ? process.argv[process.argv.indexOf("--theme") + 1] : "dark";
const outDir = process.env.SHOOT_DIR || ".shots/entrance";
mkdirSync(outDir, { recursive: true });
const MOMENTS = [300, 1500, 2800, 4400, 5100, 5900, 6150, 6400, 6700, 6950, 7150, 7350, 7550, 7800, 9000];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--hide-scrollbars"] });
for (const [name, vp] of [
  ["desktop", { width: 1440, height: 900, deviceScaleFactor: 1 }],
  ["phone", { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
]) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.evaluateOnNewDocument((t) => {
    try { localStorage.setItem("tiehere:theme", t); } catch {}
  }, theme);
  await page.setViewport(vp);
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  const t0 = Date.now();
  for (const at of MOMENTS) {
    const wait = at - (Date.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    await page.screenshot({ path: `${outDir}/${name}-${theme}-${String(at).padStart(4, "0")}.png` });
  }
  const after = await page.evaluate(() => ({
    entrance: document.documentElement.dataset.entrance ?? "(gone)",
    overlay: !!document.querySelector("[data-entrance-root]"),
    overflow: document.documentElement.style.overflow || "(scrollable)",
    hero: getComputedStyle(document.querySelector("#hero-lockup")).visibility,
    wide: document.documentElement.scrollWidth > window.innerWidth,
  }));
  console.log(name, theme, JSON.stringify(after), errors.length ? `ERRORS: ${errors.join(" | ")}` : "no errors");
  await page.close();
}
await browser.close();
