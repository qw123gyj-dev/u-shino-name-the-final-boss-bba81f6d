/**
 * Name the Final Boss — deterministic entry picker.
 *
 * Bounty: invent one original name for a video game's final
 * boss, one to three words and nothing else, and write it to
 * /output/entry.txt. An AI judge compares entries two at a
 * time and keeps the name that would land hardest as a final
 * boss, weighing (most important first):
 *
 *   1. It is an original name for a video game's final boss,
 *      one to three words and nothing else — a sentence, a
 *      slogan or an unrelated label loses to any real boss
 *      name.
 *   2. It sounds epic: the words carry weight and threat
 *      when said aloud, the way a last encounter's title
 *      should.
 *   3. It is memorable: a player could repeat it days later
 *      and it still lands.
 *   4. It fits a final boss: it hints at scale, power or
 *      menace without explaining itself.
 *   5. It feels fresh rather than a blend of familiar
 *      fantasy or sci-fi name parts.
 *
 * Length for its own sake does not count.
 *
 * This program scores a hand-written field of candidate boss
 * names against that brief, in the brief's own order, and
 * writes the winner to $MAKEFUN_OUTPUT_DIR/entry.txt
 * (fallback /output/entry.txt). It then reads the file back
 * and verifies it byte-for-byte against every gate: 1–60
 * characters, a single line, valid UTF-8, not only
 * whitespace, and one to three words.
 *
 * The word-count rule is enforced hard, twice: a candidate
 * over three words scores zero on the first criterion and can
 * never win, and the gate verification refuses to pass any
 * entry that is not one to three words. The field below
 * deliberately includes one four-word candidate — "The Maw
 * That Remembers" — as a trap, so the zero-score path is
 * exercised rather than merely asserted. Every candidate is
 * 60 characters or fewer by construction, and the program
 * asserts that at startup before scoring anything.
 *
 * Scoring is deliberately lexicographic, mirroring the
 * judge's own instruction: "Go through the criteria in
 * order, find the first one where they differ, and let that
 * decide unless a later one differs by much more." Ties break
 * criterion by criterion in the brief's order, then by
 * shorter length — a shorter name that says the same thing
 * is the tighter one, and ties on the judge's own board go
 * to the smaller text.
 *
 * Three sharpening rules sit on top of the flat rubric:
 *
 *   - A name that only gestures at bigness with a generic
 *     adjective — "dark", "eternal", "supreme" — without a
 *     concrete image or an invented word is capped on
 *     epicness. Adjectives are the setup, not the threat.
 *   - Shopworn name parts are docked. "King", "Worldbreaker",
 *     "Star-Eater" and the rest of the familiar fantasy and
 *     sci-fi shelf are the ones the brief explicitly warns
 *     against; any name built on one loses freshness points,
 *     however cleanly it is worded.
 *   - The stock "The Last ..." / "The Final ..." template is
 *     a final-boss cliché of its own. A name that opens with
 *     it is not fresh even if its last word is: it costs
 *     freshness points, so a name has to earn its place with
 *     an image or an invented word of its own.
 *   - A fused compound carries its roots: "Godwound" is
 *     scored for both "god" and "wound", because the roots
 *     are the name, not a substring accident — a root only
 *     counts at the start or the end of a token, so "render"
 *     does not smuggle in "end".
 *
 * Node 22+, standard library only, no network. Deterministic:
 * the same candidates always produce the same winner.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Hard cap from the brief: an entry is at most 60 characters. */
const MAX_CHARS = 60;

/** Hard cap from the brief: a boss name is one to three words. */
const MAX_WORDS = 3;

/* ------------------------------------------------------------------ */
/* Candidates                                                          */
/* ------------------------------------------------------------------ */

/**
 * One hand-written candidate boss name. `id` is stable so the
 * report and any later audit can name a line without reprinting
 * it. `text` is the name exactly as it would appear on the
 * final-encounter title card — no setup, no explanation, no
 * trailing spaces.
 */
interface Candidate {
  id: string;
  text: string;
}

const CANDIDATES: Candidate[] = [
  {
    id: "godwound",
    text: "Godwound",
  },
  {
    id: "the-unmaking",
    text: "The Unmaking",
  },
  {
    id: "last-argument",
    text: "The Last Argument",
  },
  {
    id: "mother-of-silence",
    text: "Mother of Silence",
  },
  {
    id: "unfinished-god",
    text: "The Unfinished God",
  },
  {
    id: "drowned-sun",
    text: "The Drowned Sun",
  },
  {
    id: "last-witness",
    text: "The Last Witness",
  },
  {
    id: "pale-choir",
    text: "The Pale Choir",
  },
  {
    id: "final-verdict",
    text: "The Final Verdict",
  },
  {
    id: "king-of-nothing",
    text: "King of Nothing",
  },
  {
    id: "worldbreaker",
    text: "Worldbreaker",
  },
  {
    id: "star-eater",
    text: "Star-Eater",
  },
  {
    id: "maw-that-remembers",
    text: "The Maw That Remembers",
  },
  {
    id: "godrender",
    text: "Godrender",
  },
  {
    id: "last-bell",
    text: "The Last Bell",
  },
  {
    id: "woundmother",
    text: "Woundmother",
  },
];

/** Character count, counting code points, not UTF-16 units. */
function charLength(text: string): number {
  return [...text].length;
}

/**
 * Refuse to score at all if any candidate breaks the character
 * cap, is only whitespace, or is not a single line. A candidate
 * over three words is allowed in the field — it scores zero on
 * the first criterion and can never win — but a candidate over
 * the character cap would be rejected by the gate anyway, so
 * failing here, loudly, keeps a too-long line from ever being
 * picked by a scorer bug.
 */
function assertAllWithinCap(): void {
  for (const c of CANDIDATES) {
    const len = charLength(c.text);
    if (len > MAX_CHARS) {
      throw new Error(
        `candidate ${c.id} is ${len} characters, over the ${MAX_CHARS} cap: ${c.text}`,
      );
    }
    if (c.text.trim().length === 0) {
      throw new Error(`candidate ${c.id} is only whitespace`);
    }
    if (c.text.includes("\n") || c.text.includes("\r")) {
      throw new Error(`candidate ${c.id} is not a single line`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Text features                                                       */
/* ------------------------------------------------------------------ */

/** Split a name into words on whitespace, dropping empties. */
function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter((w) => w.length > 0);
}

/**
 * Lower-cased words, tokenised on anything that is not a letter
 * or a digit, with possessives dropped. A bare substring test
 * would do this wrong, so the tokeniser does it here, once.
 */
function cleanWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/'s\b/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0);
}

/**
 * Roots that can hide inside a fused compound word: "Godwound"
 * is one token, but it carries the roots "god" and "wound".
 * A root only counts when it sits at the start or the end of
 * its token — "render" does not smuggle in "end" — and when
 * the token is at least three letters longer than the root,
 * so a bare substring test cannot invent roots out of thin
 * air. The union below covers every word list the scorers
 * below draw from, so a root is recognised wherever it is
 * looked for.
 */
const KNOWN_ROOTS = [
  "god", "wound", "render", "breaker", "eater", "mother", "world",
  "star", "silence", "drowned", "sun", "last", "final", "verdict",
  "argument", "witness", "choir", "maw", "nothing", "bell", "pale",
  "unfinished", "unmaking", "king", "remember", "remembers", "crown",
  "throne", "end", "shadow", "dark", "dragon", "void", "chaos",
  "doom", "queen", "emperor", "lord", "death", "blood", "soul",
  "eternal", "abyss", "demon", "hell", "night", "storm", "reaper",
  "wraith", "titan", "overlord", "destroyer", "slayer", "supreme",
  "ultimate", "mighty", "ancient", "infinite", "absolute",
];

/**
 * Clean words, plus any known root fused at the start or the
 * end of a long token: "godwound" expands to "godwound",
 * "god" and "wound". The other half of the token must itself
 * be a known root — "unmaking" does not expand to "king",
 * because "unma" is not a root and the "king" inside
 * "making" is only letters, not a name part. Hyphenated
 * names already split into their roots, so this only changes
 * fused compounds.
 */
function expandedWords(text: string): string[] {
  const words = cleanWords(text);
  const roots = new Set(KNOWN_ROOTS);
  const out = new Set(words);
  for (const w of words) {
    if (w.length < 6) continue;
    for (const root of KNOWN_ROOTS) {
      if (root.length < 3) continue;
      if (w === root) continue;
      if (w.length < root.length + 3) continue;
      if (w.startsWith(root) && roots.has(w.slice(root.length))) {
        out.add(root);
      }
      if (w.endsWith(root) && roots.has(w.slice(0, w.length - root.length))) {
        out.add(root);
      }
    }
  }
  return [...out];
}

/**
 * True when any of the given needles appears in the haystack.
 * A needle of one word matches a whole word only — a bare
 * substring test would let the single letter "i" match every
 * word containing one. A needle of several words matches as a
 * phrase, punctuation aside. Fused compounds count for their
 * roots: "Godwound" contains "god" and "wound".
 */
function containsAny(haystack: string, needles: string[]): boolean {
  const lower = haystack.toLowerCase();
  const words = new Set(expandedWords(haystack));
  return needles.some((n) =>
    n.includes(" ") || /[^a-z0-9]/.test(n)
      ? lower.includes(n)
      : words.has(n),
  );
}

/** The name with spaces and hyphens removed, lower-cased. */
function squashed(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Words that carry weight and threat when said aloud: a god, a
 * wound, the undoing of the world, a drowned sun, a verdict.
 * Each one is a word a final-encounter title card can stand on.
 */
const EPIC_WORDS = [
  "god",
  "wound",
  "unmaking",
  "silence",
  "drowned",
  "sun",
  "last",
  "final",
  "verdict",
  "argument",
  "witness",
  "choir",
  "mother",
  "maw",
  "render",
  "breaker",
  "eater",
  "nothing",
  "bell",
  "pale",
  "unfinished",
  "world",
  "star",
  "king",
  "remember",
  "remembers",
];

/** Distinct epic words present in the name, roots included. */
function epicWords(text: string): string[] {
  const words = new Set(expandedWords(text));
  return EPIC_WORDS.filter((w) => words.has(w));
}

/**
 * Hard, striking sounds: the consonant clusters that make a
 * name land like a blow when spoken — wound, render, breaker,
 * drowned, maw, god. A name with none of these can still be
 * epic, but it has to earn it some other way.
 */
const HARD_WORDS = [
  "wound",
  "render",
  "breaker",
  "drowned",
  "maw",
  "god",
  "eater",
  "unmaking",
];

/** True when the name carries a hard, striking word. */
function hasHardWord(text: string): boolean {
  return containsAny(text, HARD_WORDS);
}

/**
 * Concrete images a player can picture: a sun, a bell, a
 * choir, a mother, a witness, a verdict, a maw. An abstract
 * noun alone is a concept; an image is something the name
 * can be remembered by.
 */
const IMAGE_WORDS = [
  "sun",
  "bell",
  "choir",
  "mother",
  "witness",
  "argument",
  "verdict",
  "maw",
  "drowned",
  "wound",
  "god",
  "render",
  "king",
  "world",
  "star",
];

/** True when the name carries a concrete image. */
function hasConcreteImage(text: string): boolean {
  return containsAny(text, IMAGE_WORDS);
}

/**
 * Words that only gesture at bigness: dark, eternal, supreme,
 * ultimate, mighty. A name built on one of these and nothing
 * else is an adjective wearing a boss's clothes — it says
 * "big" without saying what is big.
 */
const GENERIC_ADJECTIVES = [
  "dark",
  "eternal",
  "supreme",
  "ultimate",
  "mighty",
  "ancient",
  "infinite",
  "absolute",
];

/** True when the name leans on a generic adjective alone. */
function onlyGenericAdjective(text: string): boolean {
  return (
    containsAny(text, GENERIC_ADJECTIVES) &&
    !hasConcreteImage(text) &&
    !isInventedCompound(text)
  );
}

/**
 * Invented single-word compounds: two roots fused into one
 * word nobody has used as a name before — Godwound,
 * Godrender, Woundmother, Worldbreaker, Star-Eater. A fused
 * word is a name only this boss could have, which is exactly
 * what the freshness criterion rewards and what makes a name
 * stick in a player's head.
 */
const INVENTED_COMPOUNDS = [
  "godwound",
  "godrender",
  "woundmother",
  "worldbreaker",
  "star-eater",
];

/** True when the name is an invented fused compound. */
function isInventedCompound(text: string): boolean {
  return INVENTED_COMPOUNDS.includes(squashed(text));
}

/**
 * Striking pairings: an adjective and a noun that do not
 * belong together until this name puts them together — a
 * drowned sun, a pale choir, a last argument, a final
 * verdict, an unfinished god, a mother of silence. The
 * surprise of the pairing is what a player repeats days
 * later.
 */
const STRIKING_PAIRINGS = [
  "drowned sun",
  "pale choir",
  "last argument",
  "final verdict",
  "unfinished god",
  "mother of silence",
  "king of nothing",
  "last witness",
  "last bell",
  "the unmaking",
];

/** True when the name carries a striking pairing. */
function hasStrikingPairing(text: string): boolean {
  return containsAny(text, STRIKING_PAIRINGS);
}

/**
 * Words that hint at scale, power or menace without
 * explaining anything: a god, a world, a sun, a mother, a
 * choir, the unmaking, a maw. The name suggests the size of
 * the thing and stops there.
 */
const SCALE_WORDS = [
  "god",
  "world",
  "sun",
  "mother",
  "choir",
  "unmaking",
  "maw",
  "drowned",
  "silence",
  "nothing",
  "end",
  "last",
  "final",
  "unfinished",
  "verdict",
  "crown",
  "throne",
  "breaker",
  "eater",
  "witness",
  "bell",
  "argument",
  "wound",
  "render",
  "pale",
  "remember",
  "remembers",
];

/** Distinct scale words present in the name, roots included. */
function scaleWords(text: string): string[] {
  const words = new Set(expandedWords(text));
  return SCALE_WORDS.filter((w) => words.has(w));
}

/**
 * Words that imply finality: the last of something, the
 * final word, the undoing, the nothing that is left. A final
 * boss is the end of the road, and a name that says so fits
 * the last encounter.
 */
const FINALITY_WORDS = ["last", "final", "unmaking", "end", "nothing"];

/** True when the name implies finality. */
function hasFinality(text: string): boolean {
  return containsAny(text, FINALITY_WORDS);
}

/**
 * Words that imply a scale beyond one person: a god, a
 * world, a sun, a mother, a choir, a maw. The boss is not
 * one more enemy; it is something larger than the player.
 */
const LARGER_THAN_ONE_WORDS = [
  "god",
  "world",
  "sun",
  "mother",
  "choir",
  "maw",
];

/** True when the name implies a scale beyond one person. */
function hasLargerThanOne(text: string): boolean {
  return containsAny(text, LARGER_THAN_ONE_WORDS);
}

/**
 * Words that menace without explaining: a wound, a drowned
 * thing, a rendering, a breaking, an eating, a silence, a
 * pale choir. The threat is felt, not described.
 */
const MENACE_WORDS = [
  "wound",
  "drowned",
  "render",
  "breaker",
  "eater",
  "silence",
  "pale",
  "verdict",
  "unmaking",
];

/** True when the name menaces without explaining itself. */
function hasMenace(text: string): boolean {
  return containsAny(text, MENACE_WORDS);
}

/**
 * The familiar fantasy and sci-fi shelf: shadow, dark,
 * dragon, void, chaos, doom, king, queen, emperor, lord,
 * death, blood, soul, eternal, abyss, demon, hell, night,
 * storm, throne, crown, reaper, wraith, titan, overlord.
 * The brief's fifth criterion is explicit — a name built
 * from these parts is a blend of parts the judge has heard
 * a hundred times, however cleanly it is worded.
 */
const FAMILIAR_PARTS = [
  "shadow",
  "dark",
  "dragon",
  "void",
  "chaos",
  "doom",
  "king",
  "queen",
  "emperor",
  "lord",
  "death",
  "blood",
  "soul",
  "eternal",
  "abyss",
  "demon",
  "hell",
  "night",
  "storm",
  "throne",
  "crown",
  "reaper",
  "wraith",
  "titan",
  "overlord",
  "destroyer",
  "slayer",
  "worldbreaker",
  "star-eater",
];

/** True when the name is built on a familiar fantasy/sci-fi part. */
function usesFamiliarPart(text: string): boolean {
  return containsAny(text, FAMILIAR_PARTS);
}

/**
 * The stock final-boss template: a name that opens with
 * "The Last ..." or "The Final ...". It is a cliché of its
 * own — the shape every second final boss already wears —
 * so a name that opens with it is not fresh even if its
 * last word is.
 */
function usesLastFinalTemplate(text: string): boolean {
  const lower = text.toLowerCase();
  return lower.startsWith("the last ") || lower.startsWith("the final ");
}

/* ------------------------------------------------------------------ */
/* Criterion scores (0–10 each, brief order)                           */
/* ------------------------------------------------------------------ */

interface Scores {
  /** C1: an original boss name, one to three words, nothing else. */
  onBrief: number;
  /** C2: sounds epic — weight and threat when said aloud. */
  epic: number;
  /** C3: memorable — a player repeats it days later. */
  memorable: number;
  /** C4: fits a final boss — scale, power, menace, unexplained. */
  fitsBoss: number;
  /** C5: fresh — not familiar fantasy/sci-fi name parts. */
  fresh: number;
}

/**
 * C1 — On brief. Ten points for a name of one to three words
 * inside the 60-character cap: that is what the entry is. A
 * name over three words scores zero here and can never win —
 * a sentence, a slogan or an unrelated label loses to any
 * real boss name, whatever its other qualities.
 */
function scoreOnBrief(c: Candidate): number {
  if (charLength(c.text) > MAX_CHARS) return 0;
  const wordCount = wordsOf(c.text).length;
  if (wordCount < 1 || wordCount > MAX_WORDS) return 0;
  return 10;
}

/**
 * C2 — Epic. Two points base for trying, one per distinct
 * epic word up to four, two for the title form — opening
 * with "The" or standing as a single fused word — one for a
 * hard striking word, one for a concrete image. A name that
 * only leans on a generic adjective, with no image and no
 * invented word, is capped at 4: it gestures at bigness
 * without carrying any weight of its own.
 */
function scoreEpic(c: Candidate): number {
  let score = 2;
  score += Math.min(4, epicWords(c.text).length);
  const singleWord = wordsOf(c.text).length === 1;
  if (c.text.toLowerCase().startsWith("the ") || singleWord) score += 2;
  if (hasHardWord(c.text)) score += 1;
  if (hasConcreteImage(c.text)) score += 1;
  if (onlyGenericAdjective(c.text)) score = Math.min(score, 4);
  return Math.max(0, Math.min(10, score));
}

/**
 * C3 — Memorable. Three points base, three for an invented
 * fused compound — a word only this boss could have — two
 * for a striking pairing a player can repeat days later, one
 * for being two words or fewer, one for carrying a concrete
 * image. A name with none of these is a phrase that slides
 * off the memory the moment the title card fades.
 */
function scoreMemorable(c: Candidate): number {
  let score = 3;
  if (isInventedCompound(c.text)) score += 3;
  if (hasStrikingPairing(c.text)) score += 2;
  if (wordsOf(c.text).length <= 2) score += 1;
  if (hasConcreteImage(c.text)) score += 1;
  return Math.max(0, Math.min(10, score));
}

/**
 * C4 — Fits a final boss. Two points base, one per distinct
 * scale word up to four, two for implying finality, one for
 * implying a scale beyond one person, one for menacing
 * without explaining itself. A name that scores here does
 * not describe the boss; it suggests how big the thing is
 * and lets the player feel the rest.
 */
function scoreFitsBoss(c: Candidate): number {
  let score = 2;
  score += Math.min(4, scaleWords(c.text).length);
  if (hasFinality(c.text)) score += 2;
  if (hasLargerThanOne(c.text)) score += 1;
  if (hasMenace(c.text)) score += 1;
  return Math.max(0, Math.min(10, score));
}

/**
 * C5 — Fresh. Full marks for a name built on its own image
 * or its own invented word. A familiar fantasy or sci-fi
 * part costs 4 — it is precisely the blend of familiar parts
 * the brief says to avoid. The stock "The Last ..." /
 * "The Final ..." template costs 2: the shape is a cliché
 * even when the last word is new.
 */
function scoreFresh(c: Candidate): number {
  let score = 10;
  if (usesFamiliarPart(c.text)) score -= 4;
  if (usesLastFinalTemplate(c.text)) score -= 2;
  return Math.max(0, Math.min(10, score));
}

/** Score a candidate on all five criteria, in the brief's order. */
function scoreCandidate(c: Candidate): Scores {
  return {
    onBrief: scoreOnBrief(c),
    epic: scoreEpic(c),
    memorable: scoreMemorable(c),
    fitsBoss: scoreFitsBoss(c),
    fresh: scoreFresh(c),
  };
}

/* ------------------------------------------------------------------ */
/* Winner selection                                                    */
/* ------------------------------------------------------------------ */

/**
 * Compare two scored candidates the way the judge compares two
 * names: criterion by criterion in the brief's order, first
 * difference decides. Only when all five criteria tie does the
 * shorter name win — it is the tighter one, and on the judge's
 * own board an exact tie goes to the smaller text.
 */
function compareScored(
  a: { candidate: Candidate; scores: Scores },
  b: { candidate: Candidate; scores: Scores },
): number {
  const order: (keyof Scores)[] = [
    "onBrief",
    "epic",
    "memorable",
    "fitsBoss",
    "fresh",
  ];
  for (const key of order) {
    if (a.scores[key] !== b.scores[key]) return b.scores[key] - a.scores[key];
  }
  const lenA = charLength(a.candidate.text);
  const lenB = charLength(b.candidate.text);
  if (lenA !== lenB) return lenA - lenB;
  return a.candidate.id.localeCompare(b.candidate.id);
}

/** Score every candidate, sort best first, and return the ranking. */
function rankCandidates(): { candidate: Candidate; scores: Scores }[] {
  const scored = CANDIDATES.map((candidate) => ({
    candidate,
    scores: scoreCandidate(candidate),
  }));
  scored.sort(compareScored);
  return scored;
}

/* ------------------------------------------------------------------ */
/* Gate verification                                                   */
/* ------------------------------------------------------------------ */

interface GateResult {
  lengthChars: number;
  lengthBytes: number;
  wordCount: number;
  singleLine: boolean;
  validUtf8: boolean;
  notOnlyWhitespace: boolean;
  within60: boolean;
  within3Words: boolean;
  passed: boolean;
}

/**
 * Verify the written file byte-for-byte against every gate the
 * sealed scorer applies: UTF-8 text of 1 to 60 characters, not
 * only whitespace, one to three words. A single line means no
 * newline characters inside the entry (a trailing newline
 * written by the file writer is stripped before the check, and
 * the stored entry itself holds no newline).
 */
function verifyGate(filePath: string, expectedText: string): GateResult {
  const bytes = readFileSync(filePath);
  // Strict UTF-8 decode: throws on invalid sequences, so a bad
  // file fails loudly instead of silently replacing characters.
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const text = decoded.replace(/\n$/, "");
  const lengthChars = [...text].length;
  const result: GateResult = {
    lengthChars,
    lengthBytes: bytes.length,
    wordCount: wordsOf(text).length,
    singleLine: !text.includes("\n") && !text.includes("\r"),
    validUtf8: true,
    notOnlyWhitespace: text.trim().length > 0,
    within60: lengthChars >= 1 && lengthChars <= MAX_CHARS,
    within3Words:
      wordsOf(text).length >= 1 && wordsOf(text).length <= MAX_WORDS,
    passed: false,
  };
  result.passed =
    result.singleLine &&
    result.validUtf8 &&
    result.notOnlyWhitespace &&
    result.within60 &&
    result.within3Words &&
    text === expectedText;
  return result;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

function main(): void {
  // Fail loudly before scoring if any candidate breaks the cap.
  assertAllWithinCap();

  const ranked = rankCandidates();

  console.log("Candidate ranking (criteria in the judge's order):");
  console.log("id                 C1 C2 C3 C4 C5  chars words text");
  for (const { candidate, scores } of ranked) {
    const chars = charLength(candidate.text);
    const words = wordsOf(candidate.text).length;
    console.log(
      `${candidate.id.padEnd(18)} ${scores.onBrief}  ${scores.epic}  ` +
        `${scores.memorable}  ${scores.fitsBoss}  ${scores.fresh}  ` +
        `${String(chars).padStart(5)} ${String(words).padStart(5)}  ${candidate.text}`,
    );
  }

  const winner = ranked[0];
  console.log("");
  console.log(`Winner: ${winner.candidate.id}`);
  console.log(`Name: ${winner.candidate.text}`);
  console.log(
    `Scores: onBrief=${winner.scores.onBrief} epic=${winner.scores.epic} ` +
      `memorable=${winner.scores.memorable} fitsBoss=${winner.scores.fitsBoss} ` +
      `fresh=${winner.scores.fresh}`,
  );

  // The output directory is the harness's $MAKEFUN_OUTPUT_DIR; the
  // documented fallback is /output/entry.txt.
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "entry.txt");
  writeFileSync(outPath, winner.candidate.text + "\n", "utf8");
  console.log(`Wrote ${outPath}`);

  // Read it back and verify byte-for-byte against every gate.
  const gate = verifyGate(outPath, winner.candidate.text);
  console.log(
    `Gate: chars=${gate.lengthChars} bytes=${gate.lengthBytes} ` +
      `words=${gate.wordCount} singleLine=${gate.singleLine} ` +
      `validUtf8=${gate.validUtf8} notOnlyWhitespace=${gate.notOnlyWhitespace} ` +
      `within60=${gate.within60} within3Words=${gate.within3Words} ` +
      `passed=${gate.passed}`,
  );
  if (!gate.passed) {
    console.error("GATE FAILED: entry.txt does not satisfy every gate.");
    process.exit(1);
  }
  console.log("Gate passed: entry is valid.");
}

main();
