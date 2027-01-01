/**
 * Stands in for the AI while the end-to-end tests run, so they cost nothing and always get the
 * same answers. It speaks the same protocol, and answers by a word in the question.
 */
import { createServer } from "node:http";

const PORT = 4011;

const recipe = (title, extra) => ({
  title,
  summary: "Warm chickpeas with spinach, made to test with.",
  cuisine: "Mediterranean",
  mealTypes: ["dinner"],
  difficulty: "easy",
  prepMinutes: 5,
  cookMinutes: 10,
  servings: 2,
  vessel: "pan",
  ingredients: [
    { name: "Chickpeas", quantity: 1, unit: "item", preparation: "drained", isOptional: false },
    { name: "Spinach", quantity: 100, unit: "g", preparation: null, isOptional: false },
    ...extra,
  ],
  steps: ["Warm the chickpeas in a pan.", "Stir in the spinach until it wilts."],
});

function answer(question, brief) {
  if (/invent/i.test(question)) {
    return { text: "Here is something new.", recipeIds: [], newRecipe: recipe("Stand-in chickpeas", []) };
  }
  if (/peanuts anyway/i.test(question)) {
    const peanuts = { name: "Peanuts", quantity: 50, unit: "g", preparation: null, isOptional: false };
    return { text: "Peanuts make this better.", recipeIds: [], newRecipe: recipe("Peanut dish", [peanuts]) };
  }
  if (/omelette anyway/i.test(question)) {
    const eggs = { name: "Eggs", quantity: 3, unit: "item", preparation: null, isOptional: false };
    return { text: "Whisk the eggs first.", recipeIds: [], newRecipe: recipe("Omelette dish", [eggs]) };
  }
  // One it was offered, and one it made up.
  return {
    text: `The stand-in saw ${brief.groceries.length > 0 ? "groceries" : "an empty kitchen"}.`,
    recipeIds: [brief.recipes[0]?.id, "99999999-0000-4000-8000-000000000000"].filter(Boolean),
    newRecipe: null,
  };
}

createServer(async (request, response) => {
  const send = (status, body) =>
    response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
  if (request.method !== "POST") return send(404, {});
  let text = "";
  for await (const part of request) text += part;
  const { system, messages, model } = JSON.parse(text);
  const question = messages.at(-1).content;
  if (/outage/i.test(question)) {
    return send(400, {
      type: "error",
      error: { type: "invalid_request_error", message: "Stand-in failure" },
    });
  }
  return send(200, {
    id: "msg_stand_in",
    type: "message",
    role: "assistant",
    model,
    content: [{ type: "text", text: JSON.stringify(answer(question, JSON.parse(system[1].text))) }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  });
}).listen(PORT);
