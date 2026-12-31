/**
 * Words printed on receipts. These lists are language and country facts, not rules, so support
 * for another country means adding its words here.
 */

/** Longest first, so "SALES TAX" isn't read as "TAX". */
export const TAX_NAMES = [
  "SALES TAX",
  "HST",
  "GST",
  "PST",
  "QST",
  "RST",
  "TVH",
  "TPS",
  "TVQ",
  "VAT",
  "TAX",
] as const;

/** Codes printed next to a price to show which taxes apply: "MILK MRJ 6.49", "SOAP 3.99 H". */
export const TAX_FLAG = /^(?:[A-Z]|[HGP]{0,2}MR[JI1\]|]?|GP|HG|TX?|NT|FS)$/;

/** Things that are paid for but aren't groceries. */
export const CHARGE =
  /\b(DEPOSIT|CRF|ECO ?FEES?|ENVIRO\w* FEES?|RECYCLING( FEE)?|CONTAINER FEE|BAG (FEE|CHARGE)|(PLASTIC|PAPER|REUSABLE|SHOPPING|CARRY) BAGS?|DELIVERY( FEE)?|SERVICE FEE|TIP)\b/;

/** Lines about money that came off. */
export const SAVING = /\b(SAVINGS?|SAVED|DISCOUNT|COUPON|REBATE|PROMO|MEMBER PRICING)\b/;

/** Lines about paying, or about the visit, that end in an amount but aren't items. */
export const PAYMENT =
  /^(VISA|MASTERCARD|MASTER CARD|AMEX|AMERICAN EXPRESS|DEBIT|INTERAC|CREDIT|CASH|CHANGE|TENDER|PAYMENT|PAID|APPROVED|AUTH|POINTS|REWARDS|ROUNDING|GIFT CARD|BALANCE|CARD|TAXABLE|NON.?TAXABLE)\b/;

/** Greetings and headings that can stand above or instead of the store's name. */
export const NOT_A_STORE = /\b(RECEIPT|INVOICE|ORDER|CUSTOMER COPY|DUPLICATE|TEL|PHONE|STORE HOURS|OPEN)\b/;

export const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
