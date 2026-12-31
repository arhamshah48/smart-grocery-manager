import { describe, expect, it } from "vitest";
import { describeMovement } from "@/services/inventory/describe-movement";
import type { Movement } from "@/services/inventory/inventory-service";

const base: Movement = {
  id: "1",
  kind: "added",
  quantityChange: 2,
  quantityAfter: 2,
  unit: "l",
  toLocationName: null,
  reason: null,
  isUndo: false,
  actorName: "Priya",
  createdAt: "2026-12-31T12:00:00Z",
};

describe("describeMovement", () => {
  it.each<[string, Partial<Movement>]>([
    ["added 2 L", {}],
    ["used 0.5 L, leaving 1.5 L", { kind: "consumed", quantityChange: -0.5, quantityAfter: 1.5 }],
    ["used the last 0.5 L", { kind: "consumed", quantityChange: -0.5, quantityAfter: 0 }],
    ["threw out 2 L (it spoiled)", { kind: "discarded", quantityChange: -2, reason: "spoiled" }],
    ["threw out 2 L", { kind: "discarded", quantityChange: -2, reason: "other" }],
    ["corrected the amount to 1 L", { kind: "adjusted", quantityChange: -1, quantityAfter: 1 }],
    ["removed it, added by mistake", { kind: "adjusted", quantityChange: -2, reason: "mistake" }],
    ["moved it to Freezer", { kind: "transferred", quantityChange: 0, toLocationName: "Freezer" }],
    ["moved 1 L to Freezer", { kind: "transferred", quantityChange: -1, toLocationName: "Freezer" }],
    [
      "started a separate 1 L in Freezer",
      { kind: "transferred", quantityChange: 1, toLocationName: "Freezer" },
    ],
  ])("says %j", (expected, movement) => {
    expect(describeMovement({ ...base, ...movement }, "en-CA").replaceAll("\u00a0", " ")).toBe(expected);
  });

  it.each<[string, Partial<Movement>]>([
    ["took back what was just added", { quantityChange: -2, quantityAfter: 0 }],
    ["put back 0.5 L", { kind: "consumed", quantityChange: 0.5 }],
    ["put back 2 L", { kind: "discarded", quantityChange: 2 }],
    ["changed the amount back to 2 L", { kind: "adjusted", quantityChange: 1 }],
    ["moved it back to Pantry", { kind: "transferred", quantityChange: 0, toLocationName: "Pantry" }],
  ])("says %j for an undo", (expected, movement) => {
    const undo = { ...base, ...movement, isUndo: true };
    expect(describeMovement(undo, "en-CA").replaceAll("\u00a0", " ")).toBe(expected);
  });
});
