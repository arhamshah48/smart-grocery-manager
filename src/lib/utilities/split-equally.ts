import { toCents } from "./money";

/**
 * Equal shares that add up to exactly the total. When the cents can't be divided, the first
 * people pay one more: 10.00 between three is 3.34, 3.33 and 3.33.
 */
export function splitEqually(total: number, people: number): number[] {
  if (people < 1) return [];
  const cents = toCents(total);
  const share = Math.floor(cents / people);
  const left = cents % people;
  return Array.from({ length: people }, (_, index) => (share + (index < left ? 1 : 0)) / 100);
}
