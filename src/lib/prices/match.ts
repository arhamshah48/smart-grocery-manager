import { mentionedIn, wordsIn } from "@/lib/recipes/identify";

/**
 * Whether a product in a store is the thing on the list. The price service guesses: for
 * "plantains" it also offers fried plantain, and for "atta" ciabatta. Showing nothing is better
 * than showing the price of something else, so anything doubtful is left out.
 */

/** Words that make something else of an ingredient, unless the list says them too. */
const SOMETHING_ELSE = new Set(
  wordsIn(
    "bagel bar beverage biscuit bun cake candy casserole cereal chip chocolate cleaner cookie cookies cracker " +
      "crisp croissant curry dessert dip dressing drink entree flavor flavored flavour flavoured fries frosting " +
      "gum jam jelly juice kit marinade meal mix mochi muffin naan noodle nugget paratha pastry patty pickle pickled " +
      "pie pizza popcorn powder powdered pudding puff puree relish roll salad salsa sandwich sauce seasoning " +
      "seed shake shampoo sherbet smoothie smoothies snack soap soup spread stew stick syrup tart tea tostone " +
      "treat vinegar wafer wrap",
  ),
);
const SPELLINGS: Record<string, string> = { daal: "dal", dahl: "dal", dhal: "dal", yoghurt: "yogurt" };
/** Ingredients that are often named in the name of another. */
const ALSO_CALLED: Record<string, string[]> = {
  ghee: ["butter"],
  plantain: ["banana"],
  whole_wheat_flour: ["flour"],
};
/** They don't narrow down what was meant. */
const FILLER = new Set(["a", "the", "of", "some", "and", "or", "fresh"]);

const words = (text: string) => wordsIn(text).map((word) => SPELLINGS[word] ?? word);

export function isSameThing(wanted: string, product: string): boolean {
  const asked = words(wanted).filter((word) => !FILLER.has(word));
  const offered = new Set(words(product));
  if (asked.length === 0 || !asked.every((word) => offered.has(word))) return false;
  if ([...offered].some((word) => SOMETHING_ELSE.has(word) && !asked.includes(word))) return false;

  const meant = mentionedIn(wanted);
  if (meant.length === 0) return true;
  const allowed = new Set<string>([...meant, ...meant.flatMap((key) => ALSO_CALLED[key] ?? [])]);
  return mentionedIn(product).every((key) => allowed.has(key));
}
