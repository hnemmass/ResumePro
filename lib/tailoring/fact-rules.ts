/**
 * The fact check's first layer, in code: a number, name or tool in new text
 * that its source lines do not have. Claims made in plain words are the
 * second layer's to find.
 */

const UNITS = [
  "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
];
const TO_TWENTY = [
  ...UNITS.slice(1), "ten", "eleven", "twelve", "thirteen", "fourteen",
  "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];
const TENS = [
  "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
];
/** "one" alone is left out: it is seldom a count. */
const DIGITS = new Map([
  ...TO_TWENTY.map((word, index) => [word, String(index + 2)] as const),
  ...TENS.map((word, index) => [word, String((index + 2) * 10)] as const),
]);
const DIGIT_WORD = new RegExp(`\\b(${[...DIGITS.keys()].join("|")})\\b`, "gi");
const TWO_PART = new RegExp(
  `\\b(${TENS.join("|")})[- ](${UNITS.join("|")})\\b`,
  "gi",
);
const SCALES: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  million: 1e6,
  b: 1e9,
  billion: 1e9,
};
const SCALED =
  /(?<![\p{L}\p{N}.])(\d+(?:\.\d+)?) ?(thousand|million|billion|k|m|b)(?![\p{L}\p{N}])/giu;
/** Amounts with no figure to compare, so the word itself must be there. */
const QUANTITY_WORD =
  /\b(?:twice|double|doubled|triple|tripled|quadrupled|halved|half|dozens?|hundreds?|thousands?|millions?|billions?|thirds|quarters|(?:two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|\d+-?)fold)\b|(?<=\b(?:a|one)[- ])(?:third|quarter)\b/gi;
/** A figure with its unit. Not one inside a word, such as "k8s". */
const FIGURE =
  /(?<![\p{L}\p{N}.])[$€£]?\d+(?:\.\d+)?(?: ?%|\+?(?:mo|y)(?![\p{L}\p{N}])|\+|x(?![\p{L}\p{N}]))?/giu;
/** Digits of other scripts, which no source is likely to share. */
const OTHER_DIGITS = /(?:(?![0-9])\p{Nd})+/gu;
const WORD = /\.?[\p{L}\p{N}][\p{L}\p{N}+#.']*/gu;

const FUNCTION_WORDS = new Set([
  "a", "an", "and", "also", "as", "at", "by", "e.g", "for", "i", "i.e", "in",
  "of", "on", "the", "to", "with",
]);

const VERBS = `achieve act add administer advise analyse analyze answer arrange
assess assist audit automate book brief champion check clarify coach
collaborate collect communicate compile complete conduct configure consolidate
consult contribute control convert coordinate create define deliver deploy
design develop devise direct document double triple halve draft earn edit enable ensure establish
evaluate execute expand facilitate fix forecast foster gather guide handle
head help hire identify implement improve increase influence initiate inspect
install integrate introduce investigate launch lead liaise maintain manage map
mentor migrate model modernise modernize monitor move negotiate onboard operate
optimise optimize organise organize own partner perform pilot prepare present
prioritise prioritize process produce provide publish reconcile record recruit
redesign reduce refine reorganise reorganize replace report research resolve
respond restructure review revise save schedule serve simplify spearhead
standardise standardize start steer streamline strengthen supervise supply
support test track train translate triage troubleshoot update use work`;
/** Forms the endings below do not give. */
const OTHER_FORMS = `began begin brought bring built build bought buy chose
choose cut drew draw drove drive found find gave give grew grow held hold kept
keep led made make met meet oversaw oversee ran run runs rebuilt rebuild
rewrote rewrite saw see sold sell sent send set sets shrank shrink sped speed
spoke speak taught teach took take undertook undertake upheld uphold won win
wrote write planned plan plans shipped ship ships`;
const NOT_VERBS = `successfully consistently additionally also actively jointly
personally directly regularly effectively efficiently independently
collaboratively proactively previously currently co cross re responsible
experienced skilled focused`;

const endings = (verb: string) => {
  const stem = verb.replace(/e$/, "");
  const past = /[^aeiou]y$/.test(verb) ? `${verb.slice(0, -1)}ied` : `${stem}ed`;
  const present = /(ch|sh|s|x)$/.test(verb)
    ? `${verb}es`
    : /[^aeiou]y$/.test(verb)
      ? `${verb.slice(0, -1)}ies`
      : `${verb}s`;
  return [verb, present, past, `${stem}ing`];
};

/** Words that open a line with a capital and name nothing. */
const OPENERS = new Set([
  ...VERBS.split(/\s+/).flatMap(endings),
  ...`${OTHER_FORMS} ${NOT_VERBS}`.split(/\s+/),
]);
const SENTENCE_START = /(?:^[-–*•]?|[.!?:;]|[\n•]) ?$/u;

/** One spelling for each figure, so that the same amount matches. */
const plain = (text: string) =>
  text
    .normalize("NFKC")
    // First, so that no later pattern has a long run of blanks to rescan.
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n[ \n]*/g, "\n")
    .replaceAll("’", "'")
    .replace(/(?<=\d),(?=\d{3})/g, "")
    .replace(TWO_PART, (_match, tens: string, unit: string) =>
      String(
        Number(DIGITS.get(tens.toLowerCase())) +
          UNITS.indexOf(unit.toLowerCase()) +
          1,
      ),
    )
    .replace(DIGIT_WORD, (word) => DIGITS.get(word.toLowerCase()) ?? word)
    .replace(SCALED, (_match, figure: string, scale: string) =>
      String(Math.round(Number(figure) * SCALES[scale.toLowerCase()])),
    )
    .replace(/ ?\b(?:percent|per cent)\b/gi, "%")
    .replace(/(\d\+?)[ -]?(?:years?|yrs?)\b/gi, "$1y")
    .replace(/(\d\+?)[ -]?months?\b/gi, "$1mo");

const numbersIn = (text: string) =>
  [FIGURE, QUANTITY_WORD, OTHER_DIGITS]
    .flatMap((pattern) => text.match(pattern) ?? [])
    .map((number) => number.replace(/ /g, "").toLowerCase());

const wordsIn = (text: string) =>
  [...text.matchAll(WORD)].map((match) => ({
    word: match[0].replace(/[.']+$/, "").replace(/'s$/i, ""),
    start: match.index,
  }));

/** Written like a name or a tool: "Jira", "node.js", "C#", "k8s". */
const looksNamed = (word: string) =>
  /\p{L}/u.test(word) &&
  (/\p{Lu}/u.test(word) ||
    /[+#]/.test(word) ||
    /.\./.test(word) ||
    /^\p{L}+\p{N}/u.test(word));

const startsSentence = (text: string, start: number) =>
  SENTENCE_START.test(text.slice(0, start));

const singular = (word: string) => word.replace(/s$/, "");

/** Lowercase forms of the words, each also without a plural "s". */
const formsOf = (words: string[]) =>
  new Set(
    words.flatMap((word) => {
      const lower = word.toLowerCase();
      return [lower, singular(lower)];
    }),
  );

/** Names in the rewrite that the sources do not have. */
function newNames(written: string, read: string): string[] {
  const words = wordsIn(read).map(({ word }) => word);
  const any = formsOf(words);
  // Mid-sentence, "Go" is a name, and "go" in a source does not show it.
  const named = formsOf(words.filter(looksNamed));

  return wordsIn(written)
    .filter(({ word, start }) => {
      const lower = word.toLowerCase();
      if (!looksNamed(word) || FUNCTION_WORDS.has(lower)) return false;

      const opening = startsSentence(written, start);
      if (opening && /^\p{Lu}\p{Ll}+$/u.test(word) && OPENERS.has(lower)) {
        return false;
      }
      const known = opening ? any : named;
      return !known.has(lower) && !known.has(singular(lower));
    })
    .map(({ word }) => word);
}

/** What to tell the person, or null when nothing was added. */
export function factFlag(rewrite: string, sources: string[]): string | null {
  const written = plain(rewrite);
  const read = plain(sources.join("\n"));

  const numbers = new Set(numbersIn(read));
  const added = [
    ...numbersIn(written).filter((n) => !numbers.has(n)),
    ...newNames(written, read),
  ];
  const once = new Map(added.map((item) => [item.toLowerCase(), item]));

  return once.size === 0
    ? null
    : `Not in its source lines: ${[...once.values()].join(", ")}`;
}
