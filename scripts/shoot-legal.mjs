/**
 * Screenshots of the legal pages at phone and desktop width in both themes,
 * and a check that none of them scrolls sideways.
 *
 *   npm run build && npm run start   # in another terminal
 *   node scripts/shoot-legal.mjs
 *
 * Writes PNGs to .shots/legal/. Dev-only; not part of the build.
 */
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.SHOOT_URL || "http://localhost:4321";
const outDir = process.env.SHOOT_DIR || ".shots/legal";
mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--hide-scrollbars"] });
let failed = 0;
for (const path of ["/privacy", "/terms", "/delete-account"]) {
  for (const width of [390, 1280]) {
    for (const theme of ["dark", "light"]) {
      const page = await browser.newPage();
      await page.evaluateOnNewDocument((t) => {
        try { localStorage.setItem("tiehere:theme", t); } catch {}
      }, theme);
      await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      await page.setViewport({ width, height: width < 600 ? 844 : 900, deviceScaleFactor: 1, isMobile: width < 600, hasTouch: width < 600 });
      await page.goto(BASE + path, { waitUntil: "networkidle0" });
      const { scroll, inner, applied } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        inner: window.innerWidth,
        applied: document.documentElement.dataset.theme || "dark",
      }));
      const name = `${path.slice(1)}-${width}-${theme}`;
      await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: true });
      const ok = scroll <= inner && applied === theme;
      if (!ok) failed++;
      console.log(`${ok ? "ok  " : "FAIL"} ${name}  width ${scroll}/${inner}  theme ${applied}`);
      await page.close();
    }
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
