/** Finds the household's own name for something, so one thing doesn't end up on the list twice. */

interface Named {
  name: string;
}

/** The words that say what it is: no accents, plurals, numbers or sizes. */
function wordsOf(text: string): Set<string> {
  const words = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\d+(?:[.,]\d+)?\s*(?:kg|g|ml|cl|l|oz|lbs?|pk|ct|%)?(?![a-z])/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !/\d/.test(word));
  return new Set(words.map(singular));
}

export function singular(word: string): string {
  if (word.length < 4 || word.endsWith("ss")) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (/(o|sh|ch|x|ss)es$/.test(word)) return word.slice(0, -2);
  return word.endsWith("s") ? word.slice(0, -1) : word;
}

/** The product with exactly this name, which is what the database looks for when saving. */
export function findByName<T extends Named>(name: string, products: readonly T[]): T | undefined {
  const typed = name.trim().replace(/\s+/g, " ").toLowerCase();
  return products.find((product) => product.name.toLowerCase() === typed);
}

/** A product whose name says the same thing: "BANANAS 1KG" is Banana. "Coconut milk" isn't Milk. */
export function findSameProduct<T extends Named>(name: string, products: readonly T[]): T | undefined {
  const words = wordsOf(name);
  if (words.size === 0) return undefined;
  return products.find((product) => {
    const other = wordsOf(product.name);
    return other.size === words.size && [...other].every((word) => words.has(word));
  });
}

/** Words that describe food without saying what it is. "Green pepper" isn't "Green peas". */
const DESCRIPTIONS = new Set(
  "black brown fresh free frozen green large light medium mini organic red small sweet white whole yellow".split(
    " ",
  ),
);

/** Products that share a word with it, closest first. Only ever offered, never chosen. */
export function suggestProducts<T extends Named>(name: string, products: readonly T[], limit = 3): T[] {
  const words = wordsOf(name);
  return products
    .map((product) => {
      const other = wordsOf(product.name);
      const shared = [...other].filter(
        (word) => word.length > 2 && !DESCRIPTIONS.has(word) && words.has(word),
      ).length;
      return { product, score: shared / new Set([...words, ...other]).size };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ product }) => product);
}
