/**
 * Which words carry the brand's two colours, and why.
 *
 * The mark is two figures, one blue and one green. The copy borrows that pair
 * as a code rather than as decoration, and the code is the same on every
 * screen:
 *
 *   "here"   GREEN   presence, proximity, the meeting itself. What you get.
 *   "trust"  BLUE    what the product checks, withholds or protects.
 *
 * A reader meets both tones in the hero's first paragraph, so the code is
 * learned once and then simply works. Blue outnumbers green on this site,
 * which is honest: most of what TieHere has to explain is the machinery that
 * makes a stranger safe to meet.
 *
 * Phrases here are matched against the prose in `site.ts`, which stays pure
 * text because it mirrors the app's own strings and must keep diffing cleanly
 * against them. Copy written inline in a component wraps `<Em>` directly
 * instead; `scripts/check-emphasis.mjs` counts both and fails if the page
 * starts collecting highlights.
 *
 * Adding a phrase is a claim that the phrase is the point of its paragraph.
 * If two phrases in one paragraph both seem to qualify, neither does.
 */

export type Tone = "here" | "trust";

/**
 * Longest match wins and only the first occurrence in a given block is
 * marked, so a phrase listed here never fires twice in one paragraph.
 */
export const EMPHASIS: ReadonlyArray<readonly [string, Tone]> = [
  // How it works. The steps are mechanism, so blue carries two of the three.
  ["a place and a window", "here"],
  ["a real phone, a real email and a real employer", "trust"],
  ["Safety features travel with you", "trust"],

  // The trust ladder. One only: the ladder already speaks in colour.
  ["locations stay redacted", "trust"],

  // The three refusals.
  ["If you said yes, you meant it.", "here"],
  ["quantised before they ever reach another device", "trust"],

  // The safety chapter, which is blue's home ground.
  ["reaches your trusted contacts", "trust"],
  ["only between people who have both cleared level 2", "trust"],

  // The questions worth asking.
  ["entirely opt-in", "trust"],
  ["never your exact position", "trust"],
  ["checks on credentials, not on character", "trust"],
];
