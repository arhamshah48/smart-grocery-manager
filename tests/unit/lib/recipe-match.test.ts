import { describe, expect, it } from "vitest";
import { groupRecipes, indexStock, matchIngredient, matchRecipe } from "@/lib/recipes/match";
import { checkRules } from "@/lib/recipes/rules";
import { NO_FOOD_RULES, type Recipe, type RecipeIngredient, type StockedItem } from "@/lib/recipes/types";

const need = (
  name: string,
  quantity?: number,
  unit?: RecipeIngredient["unit"],
  more = {},
): RecipeIngredient => ({
  name,
  quantity: quantity ?? null,
  unit: unit ?? null,
  otherQuantity: null,
  otherUnit: null,
  preparation: null,
  isOptional: false,
  ...more,
});
const have = (name: string, quantity: number, unit: StockedItem["unit"], more = {}): StockedItem => ({
  productId: name,
  name,
  quantity,
  unit,
  freshness: "fresh",
  daysLeft: 30,
  ...more,
});
const match = (ingredient: RecipeIngredient, ...stock: StockedItem[]) =>
  matchIngredient(ingredient, indexStock(stock), NO_FOOD_RULES);
const recipe = (title: string, ingredients: RecipeIngredient[], more: Partial<Recipe> = {}): Recipe => ({
  id: title,
  title,
  summary: title,
  cuisine: "Indian",
  mealTypes: ["dinner"],
  difficulty: "easy",
  prepMinutes: 10,
  cookMinutes: 20,
  servings: 2,
  vessel: "bowl",
  steps: ["Cook it."],
  source: "curated",
  ingredients,
  ...more,
});

describe("matchIngredient", () => {
  it("adds up batches in different units of the same kind", () => {
    expect(
      match(need("Potatoes", 1, "kg"), have("Potatoes", 1, "lb"), have("Potato", 600, "g")),
    ).toMatchObject({
      availability: "have",
    });
  });

  it("says how much more it takes", () => {
    expect(match(need("Milk", 1, "l"), have("Milk", 250, "ml"))).toMatchObject({
      availability: "short",
      missing: { quantity: 0.75, unit: "l" },
    });
    expect(match(need("Milk", 1, "l"))).toMatchObject({
      availability: "missing",
      missing: { quantity: 1, unit: "l" },
    });
  });

  it("doesn't count a loaf as one of the buns", () => {
    expect(match(need("Pav", 8, "item"), have("Sourdough bread", 1, "item")).availability).toBe("missing");
  });

  it("asks instead of guessing when weight and count meet", () => {
    expect(match(need("Onions", 2, "item"), have("Onions", 1, "kg")).availability).toBe("check");
  });

  it("uses the second way a recipe says an amount", () => {
    const onions = need("Onions", 300, "g", { otherQuantity: 2, otherUnit: "item" });
    expect(match(onions, have("Onions", 3, "item")).availability).toBe("have");
    expect(match(onions, have("Onions", 1, "item"))).toMatchObject({
      availability: "short",
      missing: { quantity: 1, unit: "item" },
    });
    expect(match(onions, have("Onions", 1, "item"), have("Shallots", 100, "g")).availability).toBe("check");
  });

  it("knows a jar covers a spoon, but doesn't claim it for a close call", () => {
    expect(match(need("Cumin", 1, "tsp"), have("Cumin seeds", 200, "g")).availability).toBe("have");
    expect(match(need("Flour", 2, "cup"), have("Flour", 300, "g")).availability).toBe("check");
  });

  it("doesn't offer what is past its expiry date or used up", () => {
    const expired = have("Milk", 2, "l", { freshness: "expired", daysLeft: -3 });
    expect(match(need("Milk", 1, "cup"), expired).availability).toBe("missing");
    expect(match(need("Milk", 1, "cup"), have("Milk", 0, "l")).availability).toBe("missing");
  });

  it("trusts the basics the household always has", () => {
    const rules = { ...NO_FOOD_RULES, staples: ["salt"] };
    expect(matchIngredient(need("Salt"), indexStock([]), rules).availability).toBe("staple");
    expect(matchIngredient(need("Salt"), indexStock([]), { ...rules, staples: [] }).availability).toBe(
      "missing",
    );
  });

  it("offers a swap that is in the kitchen, unless a rule forbids it", () => {
    const stock = indexStock([have("Firm tofu", 400, "g")]);
    const paneer = need("Paneer", 200, "g");
    expect(matchIngredient(paneer, stock, NO_FOOD_RULES).swap).toMatchObject({ name: "tofu" });
    expect(matchIngredient(paneer, stock, { ...NO_FOOD_RULES, allergies: ["soy"] }).swap).toBeUndefined();
  });
});

describe("matchRecipe", () => {
  it("scales to the number of people", () => {
    const { ingredients, percentage } = matchRecipe(
      recipe("Rice", [need("Rice", 200, "g"), need("Peas", 100, "g")]),
      indexStock([have("Rice", 300, "g"), have("Peas", 1, "kg")]),
      NO_FOOD_RULES,
      4,
    );
    expect(ingredients[0]).toMatchObject({
      quantity: 400,
      availability: "short",
      missing: { quantity: 100 },
    });
    expect(percentage).toBe(50);
  });

  it("doesn't count optional ingredients as missing", () => {
    const result = matchRecipe(
      recipe("Rice", [need("Rice", 200, "g"), need("Cashews", 20, "g", { isOptional: true })]),
      indexStock([have("Rice", 300, "g")]),
      NO_FOOD_RULES,
    );
    expect(result).toMatchObject({ percentage: 100, toBuy: [] });
  });
});

describe("groupRecipes", () => {
  const stock = indexStock([
    have("Rice", 1, "kg"),
    have("Spinach", 300, "g", { freshness: "urgent", daysLeft: 1 }),
    have("Paneer", 300, "g", { freshness: "soon", daysLeft: 5 }),
  ]);
  const group = (recipes: Recipe[], rules = NO_FOOD_RULES) => {
    const { leftOut, ...groups } = groupRecipes(
      recipes.map((one) => matchRecipe(one, stock, rules)),
      rules.cuisines,
    );
    const titles = Object.fromEntries(
      Object.entries(groups).map(([name, matches]) => [name, matches.map((one) => one.recipe.title)]),
    );
    return { ...titles, leftOut };
  };
  const plain = recipe("Plain rice", [need("Rice", 200, "g")]);
  const palak = recipe("Palak", [
    need("Spinach", 200, "g"),
    need("Paneer", 200, "g"),
    need("Garlic", 1, "item"),
  ]);
  const pasta = recipe("Pasta", [need("Pasta", 200, "g"), need("Tomatoes", 3, "item")], {
    cuisine: "Italian",
  });

  it("sorts by what there is to buy and what is near its date", () => {
    expect(group([plain, palak, pasta])).toEqual({
      now: ["Plain rice"],
      almost: ["Palak"],
      soon: ["Palak"],
      new: ["Pasta"],
      leftOut: 0,
    });
  });

  it("never shows a recipe that breaks an allergy, and says how many it left out", () => {
    expect(group([plain, palak], { ...NO_FOOD_RULES, allergies: ["milk"] })).toEqual({
      now: ["Plain rice"],
      almost: [],
      soon: [],
      new: [],
      leftOut: 1,
    });
  });
});

describe("checkRules", () => {
  const check = (name: string, rules: Partial<typeof NO_FOOD_RULES>) =>
    checkRules([{ name }], { ...NO_FOOD_RULES, ...rules });

  it("tells what is certain from what a label has to settle", () => {
    expect(check("Soy sauce", { allergies: ["gluten"] }).conflicts).toEqual([
      "Soy sauce contains wheat or gluten",
    ]);
    expect(check("Oats", { allergies: ["gluten"] })).toEqual({
      conflicts: [],
      unsure: ["Oats may contain wheat or gluten"],
    });
    expect(check("Miso paste", { allergies: ["soy"] })).toEqual({
      conflicts: [],
      unsure: ["Read the label on the miso paste"],
    });
    // Meat, fish and eggs are always left out, so an unknown label always has to be read.
    expect(check("Miso paste", {}).unsure).toEqual(["Read the label on the miso paste"]);
  });

  it("looks through what things are made of", () => {
    expect(check("Bacon", { avoided: ["Pork"] }).conflicts).toContain("Bacon, and you avoid pork");
    expect(check("Garlic powder", { diets: ["jain"] }).conflicts).toHaveLength(1);
    expect(check("Tahini", { allergies: ["sesame"] }).conflicts).toHaveLength(1);
    expect(check("Parmesan", { diets: ["vegetarian"] })).toMatchObject({
      conflicts: [],
      unsure: ["Some kinds of parmesan aren't vegetarian"],
    });
  });

  it.each([
    "Chicken thighs",
    "Lamb shoulder",
    "Bacon",
    "Eggs",
    "Egg whites",
    "Egg noodles",
    "Mayonnaise",
    "Salmon fillets",
    "Anchovies",
    "Oyster sauce",
    "Fish sauce",
    "Gelatin",
    "Chicken stock",
  ])("refuses %s in every kitchen, even before anyone has chosen", (name) => {
    for (const diets of [[], ["vegetarian"], ["vegan"], ["jain"], ["gluten_free"]] as const) {
      expect(check(name, { diets: [...diets] }).conflicts, diets.join()).not.toHaveLength(0);
    }
  });

  it.each(["Paneer", "Milk", "Honey", "Onions", "Eggplant", "Oyster mushrooms", "Goat cheese", "Vegan mayo"])(
    "allows %s in a vegetarian kitchen",
    (name) => expect(check(name, { diets: ["vegetarian"] }).conflicts).toEqual([]),
  );

  it.each([
    "Onions",
    "Green onions",
    "Garlic cloves",
    "Potatoes",
    "Carrots",
    "Beets",
    "Fresh ginger",
    "Mushrooms",
    "Yeast",
    "Eggplant",
    "Honey",
    "Salsa",
  ])("leaves %s out of a Pure Jain kitchen", (name) => {
    expect(check(name, { diets: ["jain"] }).conflicts).toEqual([`${name} isn't Jain`]);
  });

  it.each(["Turmeric", "Dry ginger", "Asafoetida", "Paneer", "Okra", "Cabbage", "Green banana", "Tomatoes"])(
    "keeps %s in a Pure Jain kitchen",
    (name) => expect(check(name, { diets: ["jain"] })).toEqual({ conflicts: [], unsure: [] }),
  );

  it("says what to look for on a label", () => {
    const jain = { diets: ["jain" as const] };
    expect(check("Cheddar", jain).unsure).toEqual(["Some kinds of cheddar aren't Jain"]);
    expect(check("Chili powder", jain).unsure).toEqual(["Some kinds of chili powder aren't Jain"]);
    expect(check("Pasta", {}).unsure).toEqual(["Some kinds of pasta contain eggs"]);
  });

  it("understands words for a whole group", () => {
    expect(check("Cashews", { avoided: ["nuts"] }).conflicts).toHaveLength(1);
    expect(check("Peanut butter", { avoided: ["Nuts"] }).conflicts).toHaveLength(1);
    expect(check("Ghee", { avoided: ["dairy"] }).conflicts).toHaveLength(1);
    expect(check("Aubergine", { avoided: ["eggplant"] }).conflicts).toHaveLength(1);
    expect(check("Kiwi", { avoided: ["Kiwis"] }).conflicts).toHaveLength(1);
    expect(check("Rice", { avoided: ["nuts", "dairy"] }).conflicts).toHaveLength(0);
  });
});
