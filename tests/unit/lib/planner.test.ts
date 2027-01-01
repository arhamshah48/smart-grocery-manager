import { describe, expect, it } from "vitest";
import { inSmallUnits, suggestUses, workOutNeeds } from "@/lib/planner/kitchen";
import { suggestWeek } from "@/lib/planner/suggest";
import type { PlannedMeal } from "@/lib/planner/types";
import { indexStock, matchRecipe } from "@/lib/recipes/match";
import { NO_FOOD_RULES, type Recipe, type RecipeIngredient, type StockedItem } from "@/lib/recipes/types";
import { formatWeek, formatWeekday, weekOf } from "@/lib/utilities/calendar";
import { mealSchema, cookSchema } from "@/lib/validation/planner";

const need = (
  name: string,
  quantity: number | null = null,
  unit: RecipeIngredient["unit"] = null,
  more: Partial<RecipeIngredient> = {},
): RecipeIngredient => ({
  name,
  quantity,
  unit,
  otherQuantity: null,
  otherUnit: null,
  preparation: null,
  isOptional: false,
  ...more,
});
const have = (
  name: string,
  quantity: number,
  unit: StockedItem["unit"],
  more: Partial<StockedItem> = {},
): StockedItem => ({
  productId: name,
  name,
  quantity,
  unit,
  freshness: "fresh",
  daysLeft: 30,
  ...more,
});
const recipe = (id: string, ingredients: RecipeIngredient[], more: Partial<Recipe> = {}): Recipe => ({
  id,
  title: id,
  summary: id,
  cuisine: id,
  mealTypes: ["dinner"],
  difficulty: "easy",
  prepMinutes: 10,
  cookMinutes: 10,
  servings: 2,
  vessel: "bowl",
  steps: ["Cook"],
  source: "curated",
  ingredients,
  ...more,
});
const meal = (
  id: string,
  recipeId: string | null,
  day: string,
  more: Partial<PlannedMeal> = {},
): PlannedMeal => ({
  id,
  day,
  mealType: "dinner",
  recipeId,
  title: recipeId ?? id,
  servings: 2,
  isCooked: false,
  ...more,
});
const needs = (meals: PlannedMeal[], recipes: Recipe[], stock: StockedItem[]) =>
  workOutNeeds(meals, new Map(recipes.map((one) => [one.id, one])), stock, NO_FOOD_RULES);

const MONDAY = "2027-01-04";
const TUESDAY = "2027-01-05";

describe("what a week's meals need", () => {
  const curry = recipe("curry", [need("Spinach", 300, "g")]);
  const soup = recipe("soup", [need("Spinach", 300, "g")]);

  it("doesn't count the same food for two meals", () => {
    const { matches, toBuy } = needs(
      [meal("b", "soup", TUESDAY), meal("a", "curry", MONDAY)],
      [curry, soup],
      [have("Spinach", 400, "g")],
    );
    expect(matches.get("a")!.toBuy).toEqual([]);
    expect(matches.get("b")!.toBuy).toHaveLength(1);
    expect(toBuy).toEqual([{ name: "Spinach", amount: { quantity: 200, unit: "g" }, meals: ["soup"] }]);
  });

  it("adds up what several meals are missing, whichever unit each uses", () => {
    const big = recipe("big", [need("spinach", 1, "kg")]);
    expect(needs([meal("a", "curry", MONDAY), meal("b", "big", TUESDAY)], [curry, big], []).toBuy).toEqual([
      { name: "Spinach", amount: { quantity: 1300, unit: "g" }, meals: ["curry", "big"] },
    ]);
  });

  it("leaves the amount out when weight and items can't be added", () => {
    const whole = recipe("whole", [need("Spinach", 2, "item")]);
    expect(
      needs([meal("a", "curry", MONDAY), meal("b", "whole", TUESDAY)], [curry, whole], []).toBuy,
    ).toEqual([{ name: "Spinach", amount: null, meals: ["curry", "whole"] }]);
  });

  it("follows the servings, and skips what is cooked or has no recipe", () => {
    const { toBuy } = needs(
      [
        meal("a", "curry", MONDAY, { servings: 4 }),
        meal("b", "soup", MONDAY, { isCooked: true }),
        meal("c", null, MONDAY),
        meal("d", "deleted", MONDAY),
      ],
      [curry, soup],
      [],
    );
    expect(toBuy).toEqual([{ name: "Spinach", amount: { quantity: 600, unit: "g" }, meals: ["curry"] }]);
  });

  it("uses the second amount when the kitchen counts that way", () => {
    const dish = recipe("dish", [need("Onion", 300, "g", { otherQuantity: 2, otherUnit: "item" })]);
    const { left, toBuy } = needs([meal("a", "dish", MONDAY)], [dish], [have("Onion", 5, "item")]);
    expect(toBuy).toEqual([]);
    expect(left).toMatchObject([{ name: "Onion", quantity: 3 }]);
  });
});

describe("suggesting a week", () => {
  const slots = [
    { day: MONDAY, mealType: "dinner" as const },
    { day: TUESDAY, mealType: "dinner" as const },
  ];
  const suggest = (
    recipes: Recipe[],
    more: Partial<Parameters<typeof suggestWeek>[3]> = {},
    planned: PlannedMeal[] = [],
  ) =>
    suggestWeek(slots, 2, planned, {
      recipes,
      stock: [],
      rules: NO_FOOD_RULES,
      favourites: new Set(),
      ...more,
    }).map(({ recipeId }) => recipeId);

  it("starts with what uses food near its date", () => {
    const stock = [have("Spinach", 300, "g", { freshness: "urgent", daysLeft: 1 }), have("Rice", 1, "kg")];
    expect(
      suggest([recipe("rice", [need("Rice", 100, "g")]), recipe("spinach", [need("Spinach", 300, "g")])], {
        stock,
      }),
    ).toEqual(["spinach", "rice"]);
  });

  it("never suggests what the household can't eat, however little there is to choose from", () => {
    const rules = { ...NO_FOOD_RULES, allergies: ["peanut" as const] };
    expect(suggest([recipe("satay", [need("Peanut butter", 50, "g")])], { rules })).toEqual([]);
  });

  it("repeats nothing, in the suggestions or from the plan", () => {
    const recipes = [recipe("a", [need("Rice", 1, "kg")]), recipe("b", [need("Rice", 1, "kg")])];
    expect(suggest(recipes)).toEqual(["a", "b"]);
    expect(suggest(recipes, {}, [meal("x", "a", MONDAY)])).toEqual(["b"]);
  });

  it("prefers a favourite when two are as easy", () => {
    const recipes = [recipe("a", [need("Rice", 1, "kg")]), recipe("b", [need("Rice", 1, "kg")])];
    expect(suggest(recipes, { favourites: new Set(["b"]) })[0]).toBe("b");
  });

  it("only fills a meal with what suits it", () => {
    expect(suggest([recipe("porridge", [need("Oats", 50, "g")], { mealTypes: ["breakfast"] })])).toEqual([]);
  });
});

describe("what cooking used", () => {
  const uses = (ingredients: RecipeIngredient[], stock: StockedItem[]) =>
    suggestUses(matchRecipe(recipe("dish", ingredients), indexStock(stock), NO_FOOD_RULES));

  it("suggests amounts in the kitchen's own units, and no more than there is", () => {
    expect(
      uses(
        [need("Spinach", 0.5, "kg"), need("Milk", 1, "cup")],
        [have("Spinach", 300, "g"), have("Milk", 2, "l")],
      ).uses,
    ).toMatchObject([
      { productId: "Spinach", quantity: 300, unit: "g", available: 300 },
      { productId: "Milk", quantity: 0.25, unit: "l" },
    ]);
  });

  it("asks when it can't be worked out, and says what the recipe asked for", () => {
    expect(uses([need("Spinach", 2, "cup")], [have("Spinach", 300, "g")]).uses).toMatchObject([
      { quantity: null, recipeAmount: { quantity: 2, unit: "cup" } },
    ]);
  });

  it("names spoonfuls it doesn't count, and ignores what isn't there", () => {
    expect(
      uses([need("Cumin seeds", 1, "tsp"), need("Rice", 100, "g")], [have("Cumin seeds", 50, "g")]),
    ).toEqual({ uses: [], leftOut: ["Cumin seeds"] });
  });

  it("adds up packages of one product, and one ingredient named twice", () => {
    expect(
      uses(
        [need("Spinach", 300, "g"), need("Spinach", 100, "g")],
        [have("Spinach", 200, "g"), have("Spinach", 0.3, "kg")],
      ).uses,
    ).toMatchObject([{ available: 500, quantity: 400, unit: "g" }]);
  });

  it("leaves out what has expired", () => {
    expect(
      uses([need("Spinach", 100, "g")], [have("Spinach", 300, "g", { freshness: "expired" })]).uses,
    ).toEqual([]);
  });
});

describe("amounts to check", () => {
  it("are said in small units for a metric household", () => {
    expect(inSmallUnits(0.27, "kg", true)).toEqual({ quantity: 270, unit: "g" });
    expect(inSmallUnits(0.265, "lb", true)).toEqual({ quantity: 120, unit: "g" });
    expect(inSmallUnits(1.5, "l", true)).toEqual({ quantity: 1.5, unit: "l" });
    expect(inSmallUnits(0.265, "lb", false)).toEqual({ quantity: 0.265, unit: "lb" });
  });
});

describe("weeks", () => {
  it("start on the day the household chose", () => {
    expect(weekOf("2027-01-06", 0)).toBe("2027-01-03");
    expect(weekOf("2027-01-06", 1)).toBe("2027-01-04");
    expect(weekOf("2027-01-03", 0)).toBe("2027-01-03");
    expect(weekOf("2027-01-03", 1)).toBe("2026-12-28");
  });
  it("are written the household's way", () => {
    expect(formatWeek("2026-12-28", "en-CA")).toMatch(/Dec\.? 28, 2026.*Jan\.? 3, 2027/);
    expect(formatWeekday(MONDAY, "en-CA")).toBe("Monday, January 4");
  });
});

describe("what forms send", () => {
  const details = {
    day: MONDAY,
    mealType: "dinner",
    servings: "4",
    recipeId: null,
    title: " Leftovers ",
  };
  it("needs a name without a recipe", () => {
    expect(mealSchema.parse(details)).toMatchObject({ servings: 4, title: "Leftovers" });
    expect(mealSchema.safeParse({ ...details, title: " " }).error?.issues[0]).toMatchObject({
      path: ["title"],
    });
    expect(mealSchema.safeParse({ ...details, title: "", recipeId: crypto.randomUUID() }).success).toBe(true);
    for (const wrong of [{ servings: "0" }, { servings: "1.5" }, { servings: "25" }, { day: "soon" }]) {
      expect(mealSchema.safeParse({ ...details, ...wrong }).success).toBe(false);
    }
  });
  it("leaves out what wasn't used", () => {
    const productId = crypto.randomUUID();
    expect(
      cookSchema.parse({
        uses: [
          { productId, quantity: "", unit: "g" },
          { productId, quantity: "1,5", unit: "kg" },
        ],
      }).uses,
    ).toEqual([{ productId, quantity: 1.5, unit: "kg" }]);
  });
});
