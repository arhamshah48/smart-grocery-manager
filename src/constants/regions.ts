/**
 * Everything that depends on the country lives here. To support another one, add an entry, then
 * let people pick a country in HouseholdForm. The database already takes any country and currency.
 */
export interface Region {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencyName: string;
  locale: string;
  defaultTimezone: string;
  timezones: readonly { value: string; label: string }[];
  measurementSystem: "metric" | "imperial";
  /** 0 is Sunday. */
  weekStartsOn: number;
}

export const REGIONS = [
  {
    countryCode: "CA",
    countryName: "Canada",
    currencyCode: "CAD",
    currencyName: "Canadian dollars",
    locale: "en-CA",
    defaultTimezone: "America/Toronto",
    timezones: [
      { value: "America/St_Johns", label: "Newfoundland (St. John's)" },
      { value: "America/Halifax", label: "Atlantic (Halifax)" },
      { value: "America/Toronto", label: "Eastern (Toronto)" },
      { value: "America/Winnipeg", label: "Central (Winnipeg)" },
      { value: "America/Regina", label: "Saskatchewan (Regina)" },
      { value: "America/Edmonton", label: "Mountain (Edmonton)" },
      { value: "America/Vancouver", label: "Pacific (Vancouver)" },
      { value: "America/Whitehorse", label: "Yukon (Whitehorse)" },
    ],
    measurementSystem: "metric",
    weekStartsOn: 0,
  },
] as const satisfies readonly Region[];

export const DEFAULT_REGION: Region = REGIONS[0];

export function findRegion(countryCode: string): Region | undefined {
  return REGIONS.find((region) => region.countryCode === countryCode);
}
