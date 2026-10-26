import type { ReactNode } from "react";
import { EMPHASIS, type Tone } from "@/content/emphasis";

const CLASS: Record<Tone, string> = {
  here: "em-here",
  trust: "em-trust",
};

/**
 * One emphasised phrase, for copy written inline in a component.
 *
 * The tone is the meaning, not the colour: "here" is presence, "trust" is
 * what the product checks or protects. Naming them after the hues would have
 * made the call sites unreadable the first time a hue had to change for
 * contrast, which it already has on the paper ground.
 */
export function Em({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={CLASS[tone]}>{children}</span>;
}

/**
 * The same emphasis, applied to prose that lives in `content/site.ts`.
 *
 * Matching is deliberately dumb: exact substrings, longest first, first
 * occurrence only, no regular expressions and no word stemming. A clever
 * matcher would eventually highlight a fragment inside a longer word and
 * nobody would notice until it shipped.
 */
export function Marked({ text }: { text: string }) {
  return <>{mark(text)}</>;
}

type Hit = { start: number; end: number; tone: Tone };

function mark(text: string): ReactNode[] {
  const hits: Hit[] = [];

  for (const [phrase, tone] of EMPHASIS) {
    const start = text.indexOf(phrase);
    if (start !== -1) hits.push({ start, end: start + phrase.length, tone });
  }

  // Longest first, so a phrase that contains another wins the overlap.
  hits.sort((a, b) => b.end - b.start - (a.end - a.start));

  const kept: Hit[] = [];
  for (const hit of hits) {
    if (kept.some((k) => hit.start < k.end && k.start < hit.end)) continue;
    kept.push(hit);
  }
  kept.sort((a, b) => a.start - b.start);

  const out: ReactNode[] = [];
  let at = 0;
  for (const hit of kept) {
    if (hit.start > at) out.push(text.slice(at, hit.start));
    out.push(
      <span key={hit.start} className={CLASS[hit.tone]}>
        {text.slice(hit.start, hit.end)}
      </span>,
    );
    at = hit.end;
  }
  if (at < text.length) out.push(text.slice(at));

  return out;
}
