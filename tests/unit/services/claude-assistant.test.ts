// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { claudeAssistant, readReply, toMessages } from "@/services/assistant/claude-assistant";

const reply = (body: unknown, stop_reason = "end_turn") => ({
  stop_reason,
  content: [
    { type: "thinking" },
    { type: "text", text: typeof body === "string" ? body : JSON.stringify(body) },
  ],
});
const recipe = {
  title: "Chickpeas",
  summary: "Warm chickpeas.",
  cuisine: "Mediterranean",
  mealTypes: ["dinner"],
  difficulty: "easy",
  prepMinutes: 5,
  cookMinutes: 10,
  servings: 2,
  vessel: "pan",
  ingredients: [{ name: "Chickpeas", quantity: 1, unit: null, preparation: "", isOptional: false }],
  steps: ["Warm them."],
};
const BRIEF = {
  groceries: [],
  recipes: [],
  rules: { diets: [], allergies: [], neverUse: [], disliked: [], likedCuisines: [], notes: null },
};

describe("readReply", () => {
  it("reads an answer with a new recipe, and fills in what it implies", () => {
    const answer = readReply(reply({ text: "Try this.", recipeIds: [], newRecipe: recipe }));
    expect(answer.newRecipe?.ingredients[0]).toMatchObject({ unit: "item", preparation: null });
  });

  it("drops a recipe that doesn't hold together, and keeps the rest", () => {
    for (const broken of [
      { ...recipe, servings: 0 },
      { ...recipe, steps: [] },
      { ...recipe, prepMinutes: -5 },
    ]) {
      expect(readReply(reply({ text: "Hello", recipeIds: [], newRecipe: broken })).newRecipe).toBeNull();
    }
  });

  it.each(["refusal", "max_tokens", "schema_enforcement_failed"])(
    "doesn't use an answer that stopped with %s",
    (reason) => {
      expect(() => readReply(reply({ text: "Hi", recipeIds: [], newRecipe: null }, reason))).toThrow();
    },
  );
  it("doesn't use an answer in the wrong shape", () => {
    expect(() => readReply(reply("not json"))).toThrow();
    expect(() => readReply(reply({ text: "", recipeIds: [], newRecipe: null }))).toThrow();
    expect(() => readReply({ stop_reason: "end_turn", content: [] })).toThrow();
  });
});

describe("toMessages", () => {
  it("begins with the person and takes turns", () => {
    expect(
      toMessages([
        { from: "assistant", text: "Hello" },
        { from: "person", text: "One" },
        { from: "person", text: "Two" },
        { from: "assistant", text: "Yes" },
        { from: "person", text: "Three" },
      ]),
    ).toEqual([
      { role: "user", content: "One\n\nTwo" },
      { role: "assistant", content: "Yes" },
      { role: "user", content: "Three" },
    ]);
  });
});

describe("claudeAssistant", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the kitchen apart from the instructions, and the key only in its header", async () => {
    const fetched = vi.fn(
      async (_url: unknown, _init?: RequestInit) =>
        new Response(JSON.stringify(reply({ text: "Hi", recipeIds: ["a"], newRecipe: null })), {
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetched);
    const assistant = claudeAssistant({
      apiKey: "secret-key",
      model: "some-model",
      baseUrl: "http://ai.test",
    });
    await expect(assistant.answer([{ from: "person", text: "Dinner?" }], BRIEF)).resolves.toMatchObject({
      text: "Hi",
      recipeIds: ["a"],
    });
    const [url, init] = fetched.mock.calls[0]!;
    expect(String(url)).toMatch(/^http:\/\/ai\.test\/v1\/messages/);
    // The library decides which header. The address and the body never hold it.
    expect([...new Headers(init!.headers).values()].join(" ")).toContain("secret-key");
    expect(String(url)).not.toContain("secret-key");
    const body = JSON.parse(String(init!.body));
    expect(String(init!.body)).not.toContain("secret-key");
    expect(body).toMatchObject({ model: "some-model", messages: [{ role: "user", content: "Dinner?" }] });
    expect(JSON.parse(body.system[1].text)).toEqual(BRIEF);
    expect(body).not.toHaveProperty("tools");
  });
});
