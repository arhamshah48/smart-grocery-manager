import { describe, expect, it } from "vitest";
import { CUISINES } from "@/constants/ingredients";
import { identify } from "@/lib/recipes/identify";
import { checkRules } from "@/lib/recipes/rules";
import { NO_FOOD_RULES } from "@/lib/recipes/types";
import { curatedRecipes } from "../../support/curated-recipes";

const recipes = curatedRecipes();
const fitting = (rules: Partial<typeof NO_FOOD_RULES>) =>
  recipes
    .filter(
      ({ ingredients }) => checkRules(ingredients, { ...NO_FOOD_RULES, ...rules }).conflicts.length === 0,
    )
    .map(({ title }) => title);

describe("the app's own recipes", () => {
  it("only use ingredients the app knows, or allergens could be missed", () => {
    const unknown = recipes.flatMap(({ title, ingredients }) =>
      ingredients.filter(({ name }) => !identify(name)?.isExact).map(({ name }) => `${title}: ${name}`),
    );
    expect(unknown).toEqual([]);
  });

  it("have different names and IDs, and a cuisine people can choose", () => {
    expect(new Set(recipes.map(({ title }) => title)).size).toBe(recipes.length);
    expect(new Set(recipes.map(({ id }) => id)).size).toBe(recipes.length);
    expect(recipes.filter(({ cuisine }) => !(CUISINES as readonly string[]).includes(cuisine))).toEqual([]);
  });

  it("offer something for every diet", () => {
    const vegan = fitting({ diets: ["vegan"] });
    expect(vegan).toContain("Tofu and broccoli stir-fry");
    expect(vegan).not.toContain("Palak paneer");
    expect(vegan).not.toContain("Chicken curry");

    const jain = fitting({ diets: ["jain"] });
    expect(jain).toContain("Paneer and tomato curry, no onion or garlic");
    expect(jain).toContain("Mung dal khichdi");
    for (const title of ["Palak paneer", "Everyday dal", "Potato and paneer skillet", "Spinach omelette"]) {
      expect(jain).not.toContain(title);
    }
    expect(jain.length).toBeGreaterThanOrEqual(8);

    const glutenFree = fitting({ diets: ["gluten_free"] });
    expect(glutenFree).toContain("Besan chilla");
    expect(glutenFree).not.toContain("Tomato basil pasta");
    expect(glutenFree).not.toContain("Egg fried rice");
  });

  it("leave out everything with nuts for someone allergic to them", () => {
    const titles = fitting({ allergies: ["peanut", "tree_nut"] });
    expect(titles).not.toContain("Lemon rice");
    // The nuts are optional there, but a hard limit makes no exceptions.
    expect(titles).not.toContain("Peas pulao");
    expect(titles).toContain("Everyday dal");
  });
});
