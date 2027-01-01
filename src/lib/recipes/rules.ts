import {
  type Allergen,
  ALLERGENS,
  type Diet,
  DIETS,
  factsOf,
  type IngredientKey,
  isIngredientKey,
} from "@/constants/ingredients";
import { allergensIn, identify, mentionedIn, wordsIn } from "./identify";
import type { FoodRules } from "./types";

export interface RuleCheck {
  /** Reasons not to serve it. */
  conflicts: string[];
  /** What nobody can promise without reading a label. */
  unsure: string[];
}

/** Words people use for a whole group when they say what they avoid. */
const GROUPS: Record<string, { allergens?: Allergen[]; origins?: string[] }> = {
  nut: { allergens: ["tree_nut", "peanut"] },
  "tree nut": { allergens: ["tree_nut"] },
  dairy: { allergens: ["milk"], origins: ["dairy"] },
  lactose: { allergens: ["milk"], origins: ["dairy"] },
  seafood: { allergens: ["fish", "shellfish"], origins: ["fish"] },
  shellfish: { allergens: ["shellfish"] },
  fish: { allergens: ["fish"] },
  gluten: { allergens: ["gluten"] },
  wheat: { allergens: ["gluten"] },
  soy: { allergens: ["soy"] },
  sesame: { allergens: ["sesame"] },
  mustard: { allergens: ["mustard"] },
  meat: { origins: ["meat"] },
  "red meat": { origins: ["meat"] },
  sulphite: { allergens: ["sulphites"] },
  sulfite: { allergens: ["sulphites"] },
};

/** An ingredient and everything it is made from. */
function withParts(key: IngredientKey): IngredientKey[] {
  const parts = (factsOf(key).madeFrom ?? []).filter(isIngredientKey);
  return [key, ...parts.flatMap(withParts)];
}

function look(name: string) {
  const identified = identify(name);
  const keys = [...new Set((identified ? [identified.key] : mentionedIn(name)).flatMap(withParts))];
  const facts = keys.map(factsOf);
  const allergens = allergensIn(name);
  const parts = facts.flatMap(({ has = [] }) => has);
  return {
    name,
    keys,
    words: new Set(wordsIn(name)),
    has: new Set<Allergen>([...allergens.has, ...parts]),
    may: new Set<Allergen>([...allergens.may, ...facts.flatMap(({ may = [] }) => may)]),
    origins: new Set<string>(facts.flatMap(({ origin }) => origin ?? [])),
    mayOrigins: new Set<string>(facts.flatMap(({ mayOrigin }) => mayOrigin ?? [])),
    isKnown: allergens.isKnown,
  };
}

/**
 * Holds ingredients against what a household can't eat. This is ordinary code on purpose: no
 * model decides what is safe. Optional ingredients count like any other.
 */
export function checkRules(
  ingredients: readonly { name: string }[],
  { diets, allergies, avoided }: Pick<FoodRules, "diets" | "allergies" | "avoided">,
): RuleCheck {
  const conflicts = new Set<string>();
  const unsure = new Set<string>();
  // Nothing here is ever cooked with meat, fish or eggs, even before anyone has chosen.
  const isCovered = diets.includes("jain") || diets.includes("vegetarian");
  const kept: readonly Diet[] = isCovered ? diets : ["vegetarian", ...diets];

  for (const item of ingredients.map(({ name }) => look(name))) {
    const { name } = item;
    for (const allergy of allergies) {
      const what = ALLERGENS[allergy].toLowerCase();
      if (item.has.has(allergy)) conflicts.add(`${name} contains ${what}`);
      else if (item.may.has(allergy)) unsure.add(`${name} may contain ${what}`);
    }
    for (const diet of kept) {
      const { label, avoids, without } = DIETS[diet];
      const fits = diet === "jain" ? "Jain" : label.toLowerCase();
      const origins: readonly string[] = avoids;
      if (origins.some((origin) => item.origins.has(origin)) || without.some((one) => item.has.has(one))) {
        conflicts.add(`${name} isn't ${fits}`);
      } else if (origins.some((origin) => item.mayOrigins.has(origin))) {
        unsure.add(`Some kinds of ${lowerFirst(name)} aren't ${fits}`);
      } else {
        const hidden = without.find((one) => item.may.has(one));
        if (hidden)
          unsure.add(`Some kinds of ${lowerFirst(name)} contain ${ALLERGENS[hidden].toLowerCase()}`);
      }
    }
    for (const avoid of avoided) {
      if (isAvoided(item, avoid)) conflicts.add(`${name}, and you avoid ${avoid.toLowerCase()}`);
    }
    if (!item.isKnown) unsure.add(`Read the label on the ${lowerFirst(name)}`);
  }
  return { conflicts: [...conflicts], unsure: [...unsure] };
}

function isAvoided(item: ReturnType<typeof look>, avoid: string): boolean {
  const words = wordsIn(avoid);
  if (words.length === 0) return false;
  if (words.every((word) => item.words.has(word))) return true;
  const group = GROUPS[words.join(" ")];
  if (group) {
    return (
      !!group.allergens?.some((one) => item.has.has(one)) ||
      !!group.origins?.some((origin) => item.origins.has(origin))
    );
  }
  const key = identify(avoid)?.key;
  return key !== undefined && item.keys.includes(key);
}

/** Which things in a recipe somebody would rather not have. They count against it, and no more. */
export function findDisliked(ingredients: readonly { name: string }[], disliked: string[]): string[] {
  return ingredients
    .filter(({ name }) => {
      const item = look(name);
      return disliked.some((dislike) => isAvoided(item, dislike));
    })
    .map(({ name }) => name);
}

/** What is in a recipe, for everyone to see, whatever their own rules are. */
export function describeAllergens(ingredients: readonly { name: string }[]) {
  const items = ingredients.map(({ name }) => look(name));
  const has = new Set(items.flatMap((item) => [...item.has]));
  const may = new Set(items.flatMap((item) => [...item.may]).filter((allergen) => !has.has(allergen)));
  return {
    has: [...has],
    may: [...may],
    /** Ready-made or unknown ingredients, where only the package can tell. */
    unverified: items.filter(({ isKnown }) => !isKnown).map(({ name }) => name),
  };
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
