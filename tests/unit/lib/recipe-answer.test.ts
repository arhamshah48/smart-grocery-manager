import { describe, expect, it } from "vitest";
import { answerPlainly, findForbidden, readWish } from "@/lib/recipes/answer";
import { indexStock, matchRecipe } from "@/lib/recipes/match";
import { checkRules } from "@/lib/recipes/rules";
import { type FoodRules, NO_FOOD_RULES, type StockedItem } from "@/lib/recipes/types";
import { curatedRecipes } from "../../support/curated-recipes";

const item = (name: string, quantity: number, unit: StockedItem["unit"], daysLeft = 90): StockedItem => ({
  productId: name,
  name,
  quantity,
  unit,
  daysLeft,
  freshness: daysLeft <= 7 ? "soon" : "fresh",
});
const stock = [
  item("Potatoes", 2, "kg"),
  item("Paneer", 400, "g", 3),
  item("Bell peppers", 3, "item"),
  item("Cumin", 100, "g"),
  item("Turmeric", 50, "g"),
  item("Chili powder", 50, "g"),
  item("Lemons", 2, "item"),
  item("Basmati rice", 2, "kg"),
];
const recipes = curatedRecipes();
const ask = (question: string, rules: Partial<FoodRules> = {}) => {
  const all = { ...NO_FOOD_RULES, ...rules };
  const matches = recipes.map((recipe) => matchRecipe(recipe, indexStock(stock), all));
  const { text, recipeIds } = answerPlainly(question, { matches, rules: all, stock });
  return { text, titles: recipeIds.map((id) => recipes.find((recipe) => recipe.id === id)!.title) };
};

describe("readWish", () => {
  it.each([
    ["What can I cook in 20 minutes?", { maxMinutes: 20 }],
    ["Something for half an hour", { maxMinutes: 30 }],
    ["What can I make for dinner?", { meal: "dinner" }],
    ["Suggest something using potatoes and paneer", { ingredients: ["potato", "paneer"] }],
    ["Meals using ingredients expiring soon", { usesSoon: true }],
    ["an Indian breakfast", { meal: "breakfast", cuisine: "Indian" }],
  ])("understands %s", (question, wish) => {
    expect(readWish(question, ["Indian"])).toMatchObject(wish);
  });
});

describe("answerPlainly", () => {
  it("finds a recipe by what should be in it", () => {
    const { text, titles } = ask("Suggest something using potatoes and paneer");
    expect(titles).toEqual(["Potato and paneer skillet"]);
    expect(text).toBe("One recipe fits: made with potato and paneer. You have what these need.");
  });

  it("says what a recipe is missing", () => {
    const { text, titles } = ask("What ingredients am I missing for peas pulao?");
    expect(text).toContain("For Peas pulao you still need");
    expect(text).toContain("green peas");
    expect(titles).toEqual(["Peas pulao"]);
  });

  it("offers a replacement that fits the rules", () => {
    expect(ask("Can I replace paneer with something?").text).toContain("Use tofu instead of paneer.");
    expect(ask("What can I use instead of paneer?", { allergies: ["soy"] }).text).toBe(
      "What usually replaces paneer doesn't fit your food rules.",
    );
  });

  it("never offers what the rules leave out, even by name", () => {
    expect(ask("How do I make palak paneer?", { allergies: ["milk"] })).toMatchObject({ titles: [] });
    expect(ask("Something with paneer", { diets: ["vegan"] }).titles).toEqual([]);
  });

  it("never offers meat, fish or eggs, and knows what to use instead", () => {
    for (const question of ["Something with chicken", "An egg breakfast", "How do I cook salmon?"]) {
      expect(ask(question).titles, question).toEqual([]);
    }
    expect(ask("What can I use instead of eggs?").text).toContain("Use yogurt instead of egg.");
    expect(ask("What can I use instead of onion?", { diets: ["jain"] }).text).toContain("Use cabbage");
    expect(ask("What can I use instead of garlic?", { diets: ["jain"] }).text).toContain("Use asafoetida");
  });

  it("says what it can do when a question is beyond it", () => {
    expect(ask("How is the weather?")).toMatchObject({ titles: [] });
    expect(ask("How is the weather?").text).toContain("I can find recipes");
  });
});

describe("findForbidden", () => {
  const breaks = (name: string) =>
    checkRules([{ name }], { ...NO_FOOD_RULES, allergies: ["peanut"] }).conflicts.length > 0;
  it("notices an allergen in what was written", () => {
    expect(findForbidden("Peanuts make this better.", breaks)).toEqual(["peanut"]);
    expect(findForbidden("Stir in the peanut butter.", breaks)).toEqual(["peanut butter"]);
    expect(findForbidden("Use sunflower seeds.", breaks)).toEqual([]);
    expect(findForbidden("There is no reason to avoid peanuts.", breaks)).toEqual(["peanut"]);
  });
  it("doesn't warn about what an answer leaves out", () => {
    expect(findForbidden("It works without peanuts.", breaks)).toEqual([]);
    expect(findForbidden("No cashews or peanuts in this one.", breaks)).toEqual([]);
    expect(findForbidden("No cashews. Add peanuts.", breaks)).toEqual(["peanut"]);
  });
});
