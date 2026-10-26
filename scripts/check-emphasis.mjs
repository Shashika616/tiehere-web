/**
 * Coloured emphasis is the easiest thing on this site to get wrong twice: too
 * little contrast to read, or so much of it that the page looks like a
 * highlighter went through it. Both failures are invisible to the person who
 * added the twelfth highlight, so they are measured rather than judged.
 *
 * For every highlighted phrase on the page, in both themes, this walks up to
 * the first ancestor with a real background and checks the pair clears AA for
 * body text. It also holds a budget per section.
 */
import puppeteer from "puppeteer-core";

const URL = process.env.SITE ?? "http://localhost:4321/";
const AA = 4.5;
const BUDGET_PER_SECTION = 4;
const BUDGET_TOTAL = 26;

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME ??
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "shell",
  args: ["--no-sandbox"],
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto(URL, { waitUntil: "networkidle2" });
await page.evaluate(() => document.fonts.ready);

// Open every FAQ answer, otherwise a third of the highlights are never measured.
await page.evaluate(() => {
  for (const b of document.querySelectorAll('[aria-expanded="false"]')) b.click();
});
await new Promise((r) => setTimeout(r, 700));

const failures = [];

for (const theme of ["dark", "light"]) {
  await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
  await new Promise((r) => setTimeout(r, 400));

  const found = await page.evaluate(() => {
    const parse = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const opaque = (el) => {
      for (let n = el; n; n = n.parentElement) {
        const bg = parse(getComputedStyle(n).backgroundColor);
        if (bg.length >= 3 && (bg[3] ?? 1) > 0.95) return bg.slice(0, 3);
      }
      return [0, 0, 0];
    };
    return [...document.querySelectorAll(".em-here, .em-trust")].map((el) => {
      // Two chapters do not paint their ground with a background on any
      // ancestor, so walking the tree finds the page behind them and measures
      // against the opposite of what a reader sees.
      //
      //   #safety      a gradient on ::before at z-index -1, built from
      //                --alt-scrim, which is the theme's inverse.
      //   .how-panel   a grade drawn over a photograph.
      const safety = el.closest("#safety");
      const scrim = safety
        ? parse(getComputedStyle(safety).getPropertyValue("--alt-scrim"))
        : null;
      return {
      text: el.textContent.trim().slice(0, 46),
      tone: el.classList.contains("em-here") ? "here" : "trust",
      fg: parse(getComputedStyle(el).color).slice(0, 3),
      bg: scrim && scrim.length >= 3 ? scrim.slice(0, 3) : opaque(el),
      onMedia: !!el.closest(".how-panel"),
      weight: getComputedStyle(el).fontWeight,
      section: el.closest("section")?.id || el.closest("section")?.dataset.film || "?",
      display: getComputedStyle(el).display !== "inline" ? "block" : "inline",
      };
    });
  });

  const lin = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };

  const perSection = {};
  for (const hit of found) {
    perSection[hit.section] = (perSection[hit.section] ?? 0) + 1;
    // The panel grade is two dark layers over an unknown photograph. Taking
    // the worst case, a pure white photo showing through at 10%, which is
    // more light than the gradients actually let past where the body text
    // sits, the ground composites to about this.
    const bg = hit.onMedia ? [32, 34, 36] : hit.bg;
    const r = ratio(hit.fg, bg);
    if (r < AA) {
      failures.push(
        `${theme}/${hit.section}: "${hit.text}" is ${r.toFixed(2)}:1, needs ${AA}`,
      );
    }
  }

  if (found.length > BUDGET_TOTAL) {
    failures.push(`${theme}: ${found.length} highlights on the page, budget is ${BUDGET_TOTAL}`);
  }
  for (const [section, n] of Object.entries(perSection)) {
    if (n > BUDGET_PER_SECTION) {
      failures.push(`${theme}/${section}: ${n} highlights, budget is ${BUDGET_PER_SECTION}`);
    }
  }

  const unweighted = found.filter((h) => Number(h.weight) < 500 && h.display === "inline");
  for (const h of unweighted) {
    failures.push(
      `${theme}/${h.section}: "${h.text}" carries colour with no weight change, so it is colour alone`,
    );
  }

  console.log(
    `${theme}: ${found.length} highlights ` +
      `(${found.filter((h) => h.tone === "here").length} green, ` +
      `${found.filter((h) => h.tone === "trust").length} blue) across ` +
      `${Object.keys(perSection).length} sections`,
  );
}

await browser.close();

if (failures.length) {
  console.error("\nEmphasis check failed:");
  for (const f of failures) console.error("  " + f);
  process.exit(1);
}
console.log("Emphasis check passed: every highlight clears AA, budget respected.");
