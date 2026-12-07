/**
 * Copies the terms and privacy policy from the app repository, the one
 * source of truth, into content/legal/ (committed, so the site builds on
 * its own):
 *
 *   ../Professional-Meetups-Monolith/docs/legal/terms-v<N>.md          -> content/legal/terms.md
 *   ../Professional-Meetups-Monolith/docs/legal/privacy-policy-v<N>.md -> content/legal/privacy.md
 *
 * The newest version of each is copied, and content/legal/version.json
 * records its date (from the "Last updated" line) as YYYY-MM-DD: the same
 * version name cmd/legaladmin publishes, which the pages compare with the
 * server's copy (lib/legal.ts).
 *
 *   npm run sync:legal
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "..", "Professional-Meetups-Monolith", "docs", "legal");
const target = join(root, "content", "legal");

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** "Last updated 7 December 2026." -> "2026-12-07" */
function versionOf(text, file) {
  const m = text.match(/Last updated (\d{1,2}) ([A-Za-z]+) (\d{4})/);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0;
  if (!m || month === 0) throw new Error(`${file}: no "Last updated <day> <month> <year>" line`);
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** The newest docs/legal/<prefix>-v<major>.<minor>.md. */
function newest(prefix) {
  const files = readdirSync(source)
    .map((f) => ({ f, m: f.match(new RegExp(`^${prefix}-v(\\d+)\\.(\\d+)\\.md$`)) }))
    .filter((x) => x.m)
    .sort((a, b) => Number(b.m[1]) - Number(a.m[1]) || Number(b.m[2]) - Number(a.m[2]));
  if (files.length === 0) throw new Error(`no ${prefix}-v*.md in ${source}`);
  return files[0].f;
}

mkdirSync(target, { recursive: true });
const copied = {};
for (const [prefix, name] of [["terms", "terms"], ["privacy-policy", "privacy"]]) {
  const file = newest(prefix);
  const text = readFileSync(join(source, file), "utf8");
  if (/\[(fill in|confirm|insert)/i.test(text)) throw new Error(`${file} still has a placeholder`);
  writeFileSync(join(target, `${name}.md`), text);
  copied[name] = { file, version: versionOf(text, file) };
}
if (copied.terms.version !== copied.privacy.version) {
  throw new Error(`the terms (${copied.terms.version}) and the policy (${copied.privacy.version}) have different dates`);
}
writeFileSync(
  join(target, "version.json"),
  JSON.stringify({ version: copied.terms.version, terms: copied.terms.file, privacy: copied.privacy.file }, null, 2) + "\n",
);
console.log(`content/legal: ${copied.terms.file}, ${copied.privacy.file} (version ${copied.terms.version})`);
