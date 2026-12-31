import { CHARGE, MONTHS, NOT_A_STORE, PAYMENT, SAVING, TAX_FLAG, TAX_NAMES } from "@/constants/receipt-words";
import type { MeasurementUnit } from "@/constants/units";
import { toCents } from "@/lib/utilities/money";

/** One line of print, as a reader saw it. */
export interface TextLine {
  text: string;
  /** From 0 to 100: how sure the reader is. */
  confidence: number;
}

export interface ReadItem {
  rawText: string;
  name: string;
  quantity: number;
  unit: MeasurementUnit;
  lineTotal: number;
  /** Someone has to look at this line before it can count. */
  isUncertain: boolean;
  /** A deposit or a bag rather than groceries. */
  isCharge: boolean;
}

export interface ParsedReceipt {
  storeName?: string;
  purchasedOn?: string;
  items: ReadItem[];
  discountTotal: number;
  taxes: { label: string; amount: number }[];
  total?: number;
}

const SURE = 80;
const MAX_ITEMS = 150;

/** An amount at the end of a line, perhaps with a minus sign and a tax code: "-$2.00", "4.99 H". */
const PRICE_AT_END =
  /(?:^|\s|(?<=[^\d\s]))(?<before>-)?\s?\$?\s?(?<whole>\d{1,5})[.,](?<cents>\d{2})\s?\$?(?<after>-)?(?:\s+[A-Za-z\]|*]{1,4}\d?){0,2}\s*$/;

const WEIGHT =
  /(?<amount>\d{1,3}[.,]\d{1,3})\s?(?<unit>kg|lb|g|oz)\b(?:\s*net)?\s*@\s*\$?(?<each>\d{1,4}[.,]\d{2})\s*(?:\/\s?(?:kg|lb|100\s?g))?/i;
/** "2 @ $1.49", "3 X 1.99", "2 AT 1 FOR 3.47", "2 @ 2/$5.00" */
const COUNT =
  /(?<![\d.,])(?<amount>\d{1,2})\s*(?:@|X|AT\s+1\s+FOR|EA\s*@)\s*(?:(?<per>\d)\s?\/\s?)?\$?(?<each>\d{1,4}[.,]\d{2})(?:\s*(?:EA|EACH))?/i;
const SIZE = /(?<![\d.])(\d{1,4}(?:[.,]\d{1,3})?)\s?(ML|L|KG|G|LB|OZ)\b/i;

interface Amount {
  quantity: number;
  unit: MeasurementUnit;
  /** What the line should come to, in cents, if the receipt gave a price for each. */
  expected?: number;
}

/**
 * Finds the store, date, items, taxes and total in the text of a receipt.
 *
 * Every shop prints these differently, so this looks for patterns rather than knowing any shop.
 * It never fills gaps with guesses: what isn't there stays empty, and anything doubtful is
 * marked for a person to check. Amounts are added up in cents.
 */
export function parseReceipt(
  lines: TextLine[],
  { today, dateOrder }: { today: string; dateOrder: DateOrder },
): ParsedReceipt {
  const items: ReadItem[] = [];
  const taxes = new Map<string, number>();
  let discount = 0;
  /** "SAVINGS 2.00" can be money off, or a reminder of money already taken off. */
  let mentionedSavings = 0;
  let total: number | undefined;
  let isPastItems = false;

  /** A name still waiting for its price, on the next line. */
  let waitingName: TextLine | undefined;
  /** An amount printed above the item it belongs to. */
  let waitingAmount: Amount | undefined;

  for (const line of lines) {
    const text = line.text.replace(/\s+/g, " ").trim();
    const price = readPrice(text);
    const label = (price ? text.slice(0, price.index) : text).trim();
    const words = asKeywords(label);

    if (!price) {
      const amount = isPastItems ? undefined : readAmount(text);
      if (amount && !hasName(amount.rest)) {
        // It explains the item above if the sums agree. Otherwise it is about the next one.
        const above = items.at(-1);
        if (above && toCents(above.lineTotal) === amount.expected) Object.assign(above, pick(amount));
        else waitingAmount = amount;
        waitingName = undefined;
      } else {
        waitingName = hasName(label) ? { text, confidence: line.confidence } : undefined;
      }
      continue;
    }

    const isNegative = Boolean(price.groups!.before ?? price.groups!.after);
    const cents = Number(price.groups!.whole) * 100 + Number(price.groups!.cents);

    if (/^SUB\s?-?\s?TOTAL/.test(words)) {
      isPastItems = true;
      continue;
    }
    if (isTotal(words)) {
      // A receipt can repeat its total, for example on the card slip. The first is the one to trust.
      total ??= cents;
      isPastItems = true;
      continue;
    }
    const tax = TAX_NAMES.find((name) => new RegExp(`\\b${name}\\b`).test(words));
    if (tax && !isNegative) {
      if (total === undefined) taxes.set(tax, (taxes.get(tax) ?? 0) + cents);
      isPastItems = true;
      continue;
    }
    if (isNegative) {
      if (total === undefined) discount += cents;
      continue;
    }
    if (SAVING.test(words)) {
      if (total === undefined) mentionedSavings += cents;
      continue;
    }
    if (isPastItems || PAYMENT.test(words) || items.length >= MAX_ITEMS) continue;

    const ownAmount = readAmount(label);
    const nameLine = ownAmount && !hasName(ownAmount.rest) ? waitingName : { text: label, confidence: 100 };
    waitingName = undefined;
    if (!nameLine) continue;

    const { name, count, size } = readName(
      ownAmount && nameLine.text === label ? ownAmount.rest : nameLine.text,
    );
    const amount: Amount = ownAmount ?? waitingAmount ?? { quantity: count, unit: "item" };
    waitingAmount = undefined;
    const isOff = amount.expected !== undefined && Math.abs(amount.expected - cents) > 1;
    // Four 540 mL cans are 2,160 mL. Something sold by weight already has its amount.
    const { quantity, unit } =
      size && amount.unit === "item"
        ? { quantity: round(size.quantity * amount.quantity), unit: size.unit }
        : pick(amount);

    if (!name || quantity <= 0) continue;
    items.push({
      rawText: (nameLine.text === label ? text : `${nameLine.text} ${text}`).slice(0, 200),
      name,
      quantity,
      unit,
      lineTotal: cents / 100,
      isUncertain:
        Math.min(line.confidence, nameLine.confidence) < SURE ||
        isOff ||
        !/[a-z]{3}/i.test(name) ||
        cents === 0,
      isCharge: CHARGE.test(words),
    });
  }

  // The minus sign is easy to miss, and some shops don't print one. The total settles it.
  const beforeSavings =
    items.reduce((sum, { lineTotal }) => sum + toCents(lineTotal), 0) +
    [...taxes.values()].reduce((sum, amount) => sum + amount, 0) -
    discount;
  if (mentionedSavings > 0 && beforeSavings - mentionedSavings === total) discount += mentionedSavings;

  return {
    storeName: findStoreName(lines),
    purchasedOn: findDate(lines, { today, dateOrder }),
    items,
    discountTotal: discount / 100,
    taxes: [...taxes].map(([label, amount]) => ({ label, amount: amount / 100 })),
    total: total === undefined ? undefined : total / 100,
  };
}

/** The amount the line ends with, unless it is only the price of each one: "2 @ 1.99". */
function readPrice(text: string): RegExpExecArray | undefined {
  const price = PRICE_AT_END.exec(text);
  const amount = readAmount(text);
  return price && !(amount && price.index < amount.end) ? price : undefined;
}

/** Capitals only, with the zeros and ones that readers often see inside words turned back into letters. */
function asKeywords(text: string): string {
  return text
    .toUpperCase()
    .replace(/(?<=[A-Z])0|0(?=[A-Z]{2})/g, "O")
    .replace(/(?<=[A-Z])[1|](?=[A-Z])/g, "I")
    .replace(/[^A-Z0-9%&/.@ -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const isTotal = (words: string) =>
  /^(GRAND |ORDER |AMOUNT )?(TOTAL|AMOUNT DUE|BALANCE DUE)( DUE| CAD| USD| AMOUNT| SALE| PURCHASE)?$/.test(
    words.replace(/[^A-Z ]/g, "").trim(),
  );

const hasName = (text: string) => /[a-z]{3}/i.test(text.replace(/\b(net|each|for)\b/gi, ""));

function readAmount(label: string): (Amount & { rest: string; end: number }) | undefined {
  const weight = WEIGHT.exec(label);
  const match = weight ?? COUNT.exec(label);
  if (!match) return undefined;
  const { amount, unit, each, per } = match.groups!;
  const quantity = Number(amount!.replace(",", "."));
  return {
    quantity,
    unit: (unit?.toLowerCase() as MeasurementUnit | undefined) ?? "item",
    expected: Math.round((quantity * toCents(Number(each!.replace(",", ".")))) / Number(per ?? 1)),
    rest: `${label.slice(0, match.index)} ${label.slice(match.index + match[0].length)}`.trim(),
    end: match.index + match[0].length,
  };
}

/** Takes the codes off "(2)05574236 BLACK BEANS 540ML MRJ" and keeps what they say. */
function readName(label: string) {
  const count = /^\((\d{1,2})\)/.exec(label)?.[1];
  let words = label
    .replace(/^\(\d{1,2}\)\s?/, "")
    .split(" ")
    .filter((word) => !/^\d{4,14}[A-Z]{0,2}$/.test(word));
  while (words.length > 1 && TAX_FLAG.test(words.at(-1)!)) words = words.slice(0, -1);
  const text = words.join(" ");

  const size = SIZE.exec(text);
  const withoutSize = size ? `${text.slice(0, size.index)} ${text.slice(size.index + size[0].length)}` : text;
  const name = withoutSize
    .replace(/[^\p{L}\p{N}%&'./ -]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, "")
    .slice(0, 80)
    .trim();
  return {
    name: sentenceCase(name),
    count: Number(count ?? 1),
    size: size && {
      quantity: Number(size[1]!.replace(",", ".")),
      unit: size[2]!.toLowerCase() as MeasurementUnit,
    },
  };
}

const sentenceCase = (text: string) => text.toLowerCase().replace(/\p{L}/u, (letter) => letter.toUpperCase());

function findStoreName(lines: TextLine[]): string | undefined {
  for (const { text } of lines.slice(0, 5)) {
    if (PRICE_AT_END.test(text)) return undefined;
    const name = text
      .replace(/^\W*welcome to\s+/i, "")
      .replace(/\s*(#|no\.?|store)\s*\d+.*$/i, "")
      .replace(/[^\p{L}\p{N}&'. -]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    const isAddress = /^\d/.test(name) || /\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b|\b\d{5}\b/i.test(name);
    if (/\p{L}{3}/u.test(name) && !isAddress && !NOT_A_STORE.test(name.toUpperCase())) {
      return name
        .toLowerCase()
        .replace(/(?<![\p{L}'])\p{L}/gu, (letter) => letter.toUpperCase())
        .slice(0, 80);
    }
  }
  return undefined;
}

export type DateOrder = "ymd" | "mdy" | "dmy";

/** How a household's language writes a date in numbers. */
export function dateOrderFor(locale: string): DateOrder {
  return new Intl.DateTimeFormat(locale, { year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(0)
    .filter(({ type }) => type !== "literal")
    .map(({ type }) => type[0])
    .join("") as DateOrder;
}

/**
 * The date it was bought. "03/04/2026" can be read two ways, and in Canada shops use both. If
 * the household's language doesn't settle it, the most recent day that isn't in the future is
 * offered. The review screen always shows the date in words, so a wrong one stands out.
 */
function findDate(
  lines: TextLine[],
  { today, dateOrder }: { today: string; dateOrder: DateOrder },
): string | undefined {
  for (const { text } of lines) {
    const candidates = datesIn(text.toUpperCase()).filter(({ date }) => date <= today && date > "2015");
    const usual = candidates.find(({ order }) => order === dateOrder);
    const latest = candidates
      .map(({ date }) => date)
      .sort()
      .at(-1);
    if (latest) return usual?.date ?? latest;
  }
  return undefined;
}

function datesIn(text: string): { date: string; order?: DateOrder }[] {
  const found: { date: string | undefined; order?: DateOrder }[] = [];
  const month = `(${MONTHS.join("|")})[A-Z]*`;
  const named =
    new RegExp(`(?<!\\d)(?<d>\\d{1,2})[ -]?${month}[ .,'-]*(?<y>20\\d{2}|\\d{2})(?!\\d)`).exec(text) ??
    new RegExp(`${month}[ .-]*(?<d>\\d{1,2})[ ,'-]+(?<y>20\\d{2}|\\d{2})(?![\\d:])`).exec(text);
  if (named) {
    const name = MONTHS.find((candidate) => named.includes(candidate))!;
    return [{ date: toDate(named.groups!.y!, MONTHS.indexOf(name) + 1, named.groups!.d!) }].filter(isFound);
  }

  const yearFirst = /(?<!\d)(20\d{2})[-/. ](\d{1,2})[-/. ](\d{1,2})(?!\d)/.exec(text);
  if (yearFirst) return [{ date: toDate(yearFirst[1]!, yearFirst[2]!, yearFirst[3]!) }].filter(isFound);

  const numeric = /(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})(?!\d)/.exec(text);
  if (numeric) {
    const [, a, b, c] = numeric as unknown as [string, string, string, string];
    found.push({ date: toDate(c, a, b), order: "mdy" }, { date: toDate(c, b, a), order: "dmy" });
    if (a.length === 2 && c.length === 2) found.push({ date: toDate(a, b, c), order: "ymd" });
  }
  return found.filter(isFound);
}

const isFound = <T extends { date: string | undefined }>(entry: T): entry is T & { date: string } =>
  entry.date !== undefined;

function toDate(year: string, month: string | number, day: string): string | undefined {
  const pad = (value: string | number) => String(value).padStart(2, "0");
  const date = `${year.length === 2 ? `20${year}` : year}-${pad(month)}-${pad(day)}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  // Turns down February 30, which would otherwise become March 2.
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : undefined;
}

const round = (quantity: number) => Math.round(quantity * 1000) / 1000;
const pick = ({ quantity, unit }: Amount) => ({ quantity, unit });
