import { describe, expect, it } from "vitest";
import { kitchenOf } from "@/lib/recipes/types";
import { foodRulesSchema, kitchenSchema } from "@/lib/validation/recipes";

const rules = { diets: [], allergies: [], avoided: "", disliked: "", cuisines: [], staples: [], notes: "" };

describe("what a household eats", () => {
  it("is Vegetarian or Pure Jain, and nothing until someone chooses", () => {
    expect(kitchenOf({ diets: [] })).toBeUndefined();
    expect(kitchenOf({ diets: ["gluten_free"] })).toBeUndefined();
    expect(kitchenOf({ diets: ["vegetarian", "vegan"] })).toBe("vegetarian");
    expect(kitchenOf({ diets: ["vegetarian", "jain"] })).toBe("jain");
  });

  it("can't be saved without a choice, or with one the app doesn't offer", () => {
    for (const kitchen of [undefined, null, "", "pescatarian", "vegan"]) {
      const { error } = foodRulesSchema.safeParse({ ...rules, kitchen });
      expect(error?.issues[0]).toMatchObject({
        path: ["kitchen"],
        message: "Choose Vegetarian or Pure Jain.",
      });
      expect(kitchenSchema.safeParse(kitchen).success).toBe(false);
    }
    expect(foodRulesSchema.safeParse({ ...rules, kitchen: "jain", diets: ["pescatarian"] }).success).toBe(
      false,
    );
  });

  it("reads the same when the server checks it again", () => {
    const once = foodRulesSchema.parse({
      ...rules,
      kitchen: "jain",
      diets: ["vegan"],
      avoided: "kiwi, Kiwi",
    });
    expect(once).toMatchObject({ kitchen: "jain", diets: ["vegan"], avoided: ["Kiwi"] });
    expect(foodRulesSchema.parse(once)).toEqual(once);
  });
});
