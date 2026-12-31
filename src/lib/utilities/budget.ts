import { toCents } from "@/lib/utilities/money";

export interface BudgetStatus {
  /** Below zero once more was spent than planned. */
  left: number;
  /** How much of the meter to fill, from 0 to 1. */
  share: number;
  /** "71%", which can go past a hundred. */
  percent: number;
}

/** In whole cents, so ten times 0.10 is exactly 1.00. */
export function compareWithBudget(spent: number, budget: number): BudgetStatus {
  const used = toCents(spent) / toCents(budget);
  return {
    left: (toCents(budget) - toCents(spent)) / 100,
    share: Math.min(Math.max(used, 0), 1),
    // Rounded down, so it never says 100% while there is still something left.
    percent: Math.floor(used * 100 + 1e-9),
  };
}
