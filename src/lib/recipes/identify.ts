import { type Allergen, factsOf, INGREDIENTS, type IngredientKey } from "@/constants/ingredients";
import { singular } from "@/lib/utilities/match-products";

export interface Identified {
  key: IngredientKey;
  /** False when the name says more than the app knows, as in "Greek yogurt" or "vegan cheddar". */
  isExact: boolean;
}

/** Words about size, freshness or how it was cut. They don't change what something is. */
const PLAIN = new Set(
  (
    "a of and or the fresh ripe raw organic large small medium big whole boneless skinless baby " +
    "chopped diced sliced minced grated shredded crushed peeled cubed cooked dried dry ground frozen " +
    "canned plain unsalted salted reduced low sodium fat extra finely thinly roughly leaf can tin"
  ).split(" "),
);
/** Things whose last word is an ingredient, but which are something else. */
const SOMETHING_ELSE = [
  "ice cream",
  "cream cheese",
  "goat cheese",
  "cottage cheese",
  "blue cheese",
  "condensed milk",
  "evaporated milk",
  "sour milk",
  "shaving cream",
  "hand cream",
  "face cream",
  "body butter",
  "motor oil",
  "essential oil",
  "epsom salt",
  "dish salt",
  "garlic salt",
  "lemon pepper",
];

/** The words of a name in the singular, without accents, numbers or punctuation. */
export function wordsIn(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9%]+/)
    .filter((word) => word && !/^\d+(?!%)[a-z]*$/.test(word))
    .map(singular)
    .map((word) => IRREGULAR[word] ?? word);
}
/** Where dropping the last letters leaves the wrong word. */
const IRREGULAR: Record<string, string> = { leave: "leaf", chily: "chili", chilly: "chilli", halve: "half" };

const phrase = (text: string) => wordsIn(text).join(" ");
const ALIASES = new Map<string, IngredientKey>(
  (Object.keys(INGREDIENTS) as IngredientKey[]).flatMap((key) =>
    factsOf(key).names.map((name) => [phrase(name), key] as const),
  ),
);
const LONGEST = Math.max(...[...ALIASES.keys()].map((name) => name.split(" ").length));
const OTHER_THINGS = new Set(SOMETHING_ELSE.map(phrase));

/** Every known ingredient named anywhere in the words, longest names first. */
export function mentionedIn(text: string): IngredientKey[] {
  const words = wordsIn(text);
  const found = new Set<IngredientKey>();
  let from = 0;
  while (from < words.length) {
    let size = Math.min(LONGEST, words.length - from);
    while (size > 0 && !ALIASES.has(words.slice(from, from + size).join(" "))) size -= 1;
    if (size > 0) found.add(ALIASES.get(words.slice(from, from + size).join(" "))!);
    from += Math.max(size, 1);
  }
  return [...found];
}

/**
 * What a name stands for. In English what something is comes last, so "Greek yogurt" is yogurt.
 * A name that mentions two ingredients, such as "almond butter", is neither of them.
 */
export function identify(name: string): Identified | undefined {
  // "Potatoes, peeled": what follows the comma is about the potatoes.
  const words = wordsIn(name.split(/[,(]/)[0]!);
  const start = words.findIndex((word) => !PLAIN.has(word));
  const telling = words.filter((word) => !PLAIN.has(word));
  // "Fresh curry leaves" only loses its first word, because a curry leaf isn't curry.
  const whole = ALIASES.get(words.join(" ")) ?? ALIASES.get(words.slice(Math.max(start, 0)).join(" "));
  if (whole) return { key: whole, isExact: true };

  const plain = ALIASES.get(telling.join(" "));
  if (plain) return { key: plain, isExact: true };

  for (let size = Math.min(LONGEST, telling.length - 1); size > 0; size -= 1) {
    const key = ALIASES.get(telling.slice(-size).join(" "));
    if (!key) continue;
    if (OTHER_THINGS.has(telling.slice(-2).join(" "))) return undefined;
    return mentionedIn(telling.slice(0, -size).join(" ")).length > 0 ? undefined : { key, isExact: false };
  }
  return undefined;
}

/**
 * What an ingredient contains. A name the app doesn't fully know counts everything mentioned in
 * it, and is never treated as checked.
 */
export function allergensIn(name: string): { has: Allergen[]; may: Allergen[]; isKnown: boolean } {
  const identified = identify(name);
  if (identified?.isExact) {
    const { has = [], may = [], readyMade } = factsOf(identified.key);
    return { has: [...has], may: [...may], isKnown: !readyMade };
  }
  const mentioned = mentionedIn(name).map(factsOf);
  return {
    has: [...new Set(mentioned.flatMap(({ has = [] }) => has))],
    may: [...new Set(mentioned.flatMap(({ may = [] }) => may))],
    isKnown: false,
  };
}
