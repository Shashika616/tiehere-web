/**
 * The mark carries the brand pair and nothing else.
 *
 * The colourway has been changed and changed back once already, and a wrong
 * fill is the kind of thing that looks deliberate in a screenshot, so the two
 * fills are asserted rather than eyeballed. Both themes, both lockups, and the
 * finale, which animates the same two paths.
 */
import puppeteer from "puppeteer-core";

const BLUE = "rgb(0, 117, 246)";
const GREEN = "rgb(52, 194, 76)";
const URL = process.env.SITE ?? "http://localhost:4321/";

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME ??
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "shell",
  args: ["--no-sandbox"],
});

const failures = [];
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto(URL, { waitUntil: "networkidle2" });
await page.evaluate(() => document.fonts.ready);

for (const theme of ["dark", "light"]) {
  await page.evaluate((t) => {
    document.documentElement.setAttribute("data-theme", t);
  }, theme);
  await new Promise((r) => setTimeout(r, 300));

  const seen = await page.evaluate(() => {
    const read = (el) => ({
      a: getComputedStyle(el.querySelector(".mark-figure-a")).fill,
      b: getComputedStyle(el.querySelector(".mark-figure-b")).fill,
    });
    const out = {};
    for (const id of ["hero-lockup", "nav-lockup"]) {
      const el = document.getElementById(id);
      out[id] = el?.querySelector(".mark-figure-a") ? read(el) : null;
    }
    const finale = document.querySelector("#get");
    out.finale = finale?.querySelector(".mark-figure-a") ? read(finale) : null;
    out.drawable = document.querySelectorAll("#get .mark-draw").length;
    return out;
  });

  for (const [where, fills] of Object.entries(seen)) {
    if (where === "drawable") continue;
    if (!fills) {
      failures.push(`${theme}/${where}: no mark figures found`);
      continue;
    }
    if (fills.a !== BLUE) failures.push(`${theme}/${where}: figure A is ${fills.a}, expected ${BLUE}`);
    if (fills.b !== GREEN) failures.push(`${theme}/${where}: figure B is ${fills.b}, expected ${GREEN}`);
  }
  if (seen.drawable !== 2) {
    failures.push(`${theme}: finale has ${seen.drawable} .mark-draw paths, expected 2`);
  }
}

await browser.close();

if (failures.length) {
  console.error("Mark check failed:");
  for (const f of failures) console.error("  " + f);
  process.exit(1);
}
console.log("Mark check passed: blue + green in both themes, finale wired.");
