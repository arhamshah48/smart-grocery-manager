/**
 * The number under the bars. A UPC is an EAN-13 with its leading zero left off, so everything is
 * turned into EAN-13 or EAN-8 before it is looked up or kept.
 */

export type BarcodeProblem = "not_a_barcode" | "wrong_check_digit" | "store_label";
export type ParsedBarcode = { ok: true; barcode: string } | { ok: false; problem: BarcodeProblem };

export const BARCODE_PROBLEMS: Record<BarcodeProblem, string> = {
  not_a_barcode: "Enter the 8, 12 or 13 digits under the bars.",
  wrong_check_digit: "One of those digits is wrong. Check them against the package.",
  store_label:
    "That's a store's own label, printed for this one package, so it can't be looked up. Add the item by hand.",
};

export function parseBarcode(text: string, { isUpcE = false } = {}): ParsedBarcode {
  const digits = text.replace(/[\s-]/g, "");
  if (!/^(\d{8}|\d{12,13})$/.test(digits)) return { ok: false, problem: "not_a_barcode" };

  const barcode = normalise(digits, isUpcE);
  if (!barcode) return { ok: false, problem: "wrong_check_digit" };
  // Prefix 2 is for labels a store prints itself, such as cheese by weight. The number holds
  // the price of that one piece, so it would never match again.
  if (/^(02|2)\d{11,12}$/.test(barcode)) return { ok: false, problem: "store_label" };
  return { ok: true, barcode };
}

function normalise(digits: string, isUpcE: boolean): string | undefined {
  if (digits.length > 8) return checked(digits.padStart(13, "0"));
  // Both kinds have eight digits. Someone typing doesn't know which one they have.
  const ean8 = checked(digits);
  const upcE = checked(expandUpcE(digits));
  return isUpcE ? upcE : (ean8 ?? upcE);
}

const checked = (barcode: string | undefined) =>
  barcode && hasValidCheckDigit(barcode) ? barcode : undefined;

function hasValidCheckDigit(barcode: string): boolean {
  const sum = [...barcode.padStart(14, "0")].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 3 : 1),
    0,
  );
  return sum % 10 === 0;
}

/** UPC-E leaves out a run of zeros. Its last digit says where they go. */
function expandUpcE(digits: string): string | undefined {
  const match = /^([01])(\d)(\d)(\d)(\d)(\d)(\d)(\d)$/.exec(digits);
  if (!match) return undefined;
  const [, system, a, b, c, d, e, last, check] = match;
  const body =
    last! <= "2"
      ? `${a}${b}${last}0000${c}${d}${e}`
      : last === "3"
        ? `${a}${b}${c}00000${d}${e}`
        : last === "4"
          ? `${a}${b}${c}${d}00000${e}`
          : `${a}${b}${c}${d}${e}0000${last}`;
  return `0${system}${body}${check}`;
}
