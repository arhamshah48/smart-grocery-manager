import { describe, expect, it } from "vitest";
import { allergensIn, identify } from "@/lib/recipes/identify";

describe("identify", () => {
  it.each([
    ["Chicken thighs", "chicken"],
    ["Basmati rice", "rice"],
    ["Potatoes, peeled", "potato"],
    ["2% milk", "milk"],
    ["Fresh curry leaves", "curry_leaves"],
    ["Bell peppers", "bell_pepper"],
    ["Low sodium soy sauce", "soy_sauce"],
    ["Peanut butter", "peanut_butter"],
    ["Coconut milk", "coconut_milk"],
    ["Eggs", "egg"],
    ["Green chilies", "chili"],
    ["Garlic cloves", "garlic"],
    ["Bhindi", "okra"],
    ["Dried fenugreek leaves", "fenugreek_leaves"],
    ["Chana dal", "chana_dal"],
  ])("knows %s", (name, key) => {
    expect(identify(name)).toEqual({ key, isExact: true });
  });

  it.each([
    ["Greek yogurt", "yogurt"],
    ["Vegan cheddar", "cheddar"],
  ])("takes %s by its last word, without being sure", (name, key) => {
    expect(identify(name)).toEqual({ key, isExact: false });
  });

  it.each([
    "Almond butter",
    "Ice cream",
    "Banana bread",
    "Chicken soup",
    "Potato chips",
    "Apple juice",
    "Infant formula",
    "",
  ])("doesn't mistake %s for an ingredient", (name) => {
    expect(identify(name)).toBeUndefined();
  });
});

describe("allergensIn", () => {
  it("counts everything a name mentions when it isn't sure", () => {
    const { has, isKnown } = allergensIn("Almond butter");
    expect(has).toEqual(expect.arrayContaining(["tree_nut", "milk"]));
    expect(isKnown).toBe(false);
  });
  it("never calls an unknown or ready-made ingredient checked", () => {
    expect(allergensIn("Miso paste")).toEqual({ has: [], may: [], isKnown: false });
    expect(allergensIn("Bread").isKnown).toBe(false);
  });
});
