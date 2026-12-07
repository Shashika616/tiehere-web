/**
 * The terms and the privacy policy, for /terms, /privacy and /delete-account.
 *
 * # WHERE THE TEXT COMES FROM
 *
 * One source: the Markdown in the app repository (docs/legal), which
 * `npm run sync:legal` copies into content/legal/ so the site always builds
 * on its own. On top of that, the pages read the backend's current copy
 * (GET /v1/legal, the text the app shows) and refresh it hourly, so a
 * version published with cmd/legaladmin reaches the website without a
 * redeploy, exactly as it reaches the app without a release.
 *
 * The server's copy is used only when its version is a date no older than
 * the committed one. Before the first publish the server answers with its
 * own interim text, and an older server must never replace newer text here.
 *
 * # WHAT IT RENDERS
 *
 * The Markdown these documents use, as React elements (no raw HTML is ever
 * injected): `#` to `###` headings with stable ids, paragraphs, `-` and
 * numbered lists, `**bold**`, pipe tables (each cell carries its column
 * header as `data-label`, so narrow screens can stack a row), email
 * addresses as mailto links and `[text](url)` links to web or mail. The same
 * subset the app renders (frontend/lib/features/legal/legal_markdown.dart),
 * and as tolerant: `---` rules are dropped and `> ` quotes read as
 * paragraphs, so a later version never shows raw markup.
 */
import { createElement as h, Fragment, type ReactNode } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export type LegalKind = "terms" | "privacy";

/** The backend the app reads; overridable for local builds. */
const API = process.env.TIEHERE_API_URL ?? "https://meetups-backend-k7eklebcwq-el.a.run.app";

/** How often a page asks the backend for a newer version, in seconds. */
export const LEGAL_REVALIDATE = 3600;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function bundled(kind: LegalKind): { markdown: string; version: string } {
  const dir = join(process.cwd(), "content", "legal");
  const { version } = JSON.parse(readFileSync(join(dir, "version.json"), "utf8")) as { version: string };
  return { markdown: readFileSync(join(dir, `${kind}.md`), "utf8"), version };
}

/** The current text of [kind]: the server's when it is at least as new. */
export async function legalMarkdown(kind: LegalKind): Promise<{ markdown: string; version: string; source: "server" | "bundled" }> {
  const local = bundled(kind);
  try {
    const res = await fetch(`${API}/v1/legal`, {
      next: { revalidate: LEGAL_REVALIDATE },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const body = (await res.json()) as Record<string, unknown>;
      const version = typeof body.version === "string" ? body.version : "";
      const text = typeof body[kind] === "string" ? (body[kind] as string) : "";
      if (DATE.test(version) && version >= local.version && text.startsWith("# ")) {
        return { markdown: text, version, source: "server" };
      }
    }
  } catch {
    // Unreachable or slow: the committed copy is always good to show.
  }
  return { ...local, source: "bundled" };
}

/** "10. Deleting your account" -> "10-deleting-your-account". */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/\*\*/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

type Block =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[]; ordered: boolean }
  | { type: "table"; headers: string[]; rows: string[][] };

const HEADING = /^(#{1,6})\s+(.*?)\s*#*$/;
const SEPARATOR = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const RULE = /^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$/;
const BULLET = /^[-*+]\s+(.*)$/;
const NUMBERED = /^\d{1,3}[.)]\s+(.*)$/;

function cells(row: string): string[] {
  let r = row.trim();
  if (r.startsWith("|")) r = r.slice(1);
  if (r.endsWith("|")) r = r.slice(0, -1);
  return r.split("|").map((c) => c.trim());
}

export function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  const startsBlock = (l: string) => HEADING.test(l) || RULE.test(l) || BULLET.test(l) || NUMBERED.test(l) || l.startsWith("|");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (line === "" || RULE.test(line)) {
      i++;
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ type: "heading", level: Math.min(heading[1].length, 3) as 1 | 2 | 3, text: heading[2].trim() });
      i++;
      continue;
    }
    const listKind = BULLET.test(line) ? BULLET : NUMBERED.test(line) ? NUMBERED : null;
    if (listKind) {
      const items: string[] = [];
      while (i < lines.length && listKind.test(lines[i].trim()) && !RULE.test(lines[i].trim())) {
        items.push(lines[i].trim().match(listKind)![1].trim());
        i++;
      }
      blocks.push({ type: "list", items, ordered: listKind === NUMBERED });
      continue;
    }
    if (line.startsWith("|") && i + 1 < lines.length && SEPARATOR.test(lines[i + 1].trim())) {
      const headers = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const c = cells(lines[i]);
        rows.push(headers.map((_, n) => c[n] ?? ""));
        i++;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length) {
      let l = lines[i].trim();
      if (l === "" || (para.length > 0 && startsBlock(l))) break;
      if (l.startsWith(">")) l = l.replace(/^>+\s?/, "");
      para.push(l);
      i++;
    }
    const text = para.join(" ").trim();
    if (text) blocks.push({ type: "paragraph", text });
  }
  return blocks;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Only web pages, site paths and mail: never javascript: or the like. */
function safeHref(url: string): string | null {
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    const u = new URL(url);
    return ["https:", "http:", "mailto:"].includes(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
}

function emails(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  let n = 0;
  for (const m of text.matchAll(EMAIL)) {
    if (m.index! > at) out.push(text.slice(at, m.index));
    out.push(h("a", { key: `${key}e${n++}`, href: `mailto:${m[0]}` }, m[0]));
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

function links(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  let n = 0;
  for (const m of text.matchAll(LINK)) {
    if (m.index! > at) out.push(...emails(text.slice(at, m.index), `${key}t${n}`));
    const href = safeHref(m[2]);
    out.push(href ? h("a", { key: `${key}l${n}`, href }, m[1]) : m[1]);
    n++;
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push(...emails(text.slice(at), `${key}t${n}`));
  return out;
}

/** `**bold**` pairs (a lone `**` stays as written), links and emails. */
export function inline(text: string, key = "i"): ReactNode[] {
  const parts = text.replace(/`([^`]+)`/g, "$1").split("**");
  const paired = parts.length % 2 === 1 ? parts.length : parts.length - 1;
  const out: ReactNode[] = [];
  parts.forEach((part, p) => {
    const bold = p % 2 === 1 && p < paired;
    const piece = p % 2 === 1 && !bold ? `**${part}` : part;
    if (!piece) return;
    const runs = links(piece, `${key}p${p}`);
    out.push(bold ? h("strong", { key: `${key}b${p}` }, ...runs) : h(Fragment, { key: `${key}f${p}` }, ...runs));
  });
  return out;
}

export type LegalPage = {
  /** The file's `#` heading. */
  title: string;
  /** The "Version 1.0. Last updated ..." line under it. */
  lede: string;
  body: ReactNode;
  version: string;
};

/** [kind] as a page: its title, its version line, and the rest. */
export async function legalPage(kind: LegalKind): Promise<LegalPage> {
  const { markdown, version } = await legalMarkdown(kind);
  const blocks = parseBlocks(markdown);
  let title = kind === "terms" ? "Terms and Conditions" : "Privacy Policy";
  let lede = "";
  const first = blocks[0];
  if (first?.type === "heading" && first.level === 1) {
    title = first.text.replace(/\*\*/g, "");
    blocks.shift();
  }
  const second = blocks[0];
  if (second?.type === "paragraph" && /^Version\b/.test(second.text)) {
    lede = second.text;
    blocks.shift();
  }
  return { title, lede, body: renderBlocks(blocks), version };
}

/** The blocks of section `## <n>. ...` of [kind], without its heading. */
export async function legalSection(kind: LegalKind, number: number): Promise<{ id: string; body: ReactNode } | null> {
  const blocks = parseBlocks((await legalMarkdown(kind)).markdown);
  const start = blocks.findIndex((b) => b.type === "heading" && b.level === 2 && b.text.startsWith(`${number}.`));
  if (start < 0) return null;
  const end = blocks.findIndex((b, n) => n > start && b.type === "heading" && b.level <= 2);
  const heading = blocks[start] as { text: string };
  return { id: slug(heading.text), body: renderBlocks(blocks.slice(start + 1, end < 0 ? undefined : end)) };
}

export function renderBlocks(blocks: Block[]): ReactNode {
  const used = new Map<string, number>();
  return blocks.map((b, n) => {
    const key = `b${n}`;
    switch (b.type) {
      case "heading": {
        let id = slug(b.text) || `section-${n}`;
        const seen = used.get(id) ?? 0;
        used.set(id, seen + 1);
        if (seen) id = `${id}-${seen + 1}`;
        return h(b.level === 3 ? "h3" : "h2", { key, id }, ...inline(b.text, key));
      }
      case "paragraph":
        return h("p", { key }, ...inline(b.text, key));
      case "list":
        return h(b.ordered ? "ol" : "ul", { key }, ...b.items.map((item, i) => h("li", { key: `${key}i${i}` }, ...inline(item, `${key}i${i}`))));
      case "table":
        return h(
          "div",
          { key, className: "doc-table" },
          h(
            "table",
            null,
            h("thead", null, h("tr", null, ...b.headers.map((c, i) => h("th", { key: i, scope: "col" }, ...inline(c, `${key}h${i}`))))),
            h(
              "tbody",
              null,
              ...b.rows.map((row, r) =>
                h(
                  "tr",
                  { key: r },
                  ...row.map((c, i) =>
                    i === 0
                      ? h("th", { key: i, scope: "row", "data-label": b.headers[i] }, ...inline(c, `${key}r${r}c${i}`))
                      : h("td", { key: i, "data-label": b.headers[i] }, ...inline(c, `${key}r${r}c${i}`)),
                  ),
                ),
              ),
            ),
          ),
        );
    }
  });
}
