export function formatMoney(amount: number, currencyCode: string, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: currencyCode }).format(amount);
}

/** Whole cents add up exactly. Dollars as JavaScript numbers don't: 0.1 + 0.2 isn't 0.3. */
export const toCents = (amount: number) => Math.round(amount * 100);
