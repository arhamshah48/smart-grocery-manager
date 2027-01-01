/** Where store prices can be looked up, by country. The names are the ones the price service knows. */
const PRICE_CITIES: Record<string, readonly string[]> = {
  CA: [
    "Calgary, AB",
    "Charlottetown, PE",
    "Edmonton, AB",
    "Gatineau, QC",
    "Halifax, NS",
    "Moncton, NB",
    "Montreal, QC",
    "Ottawa, ON",
    "Quebec City, QC",
    "Saskatoon, SK",
    "St. John's, NL",
    "Toronto, ON",
    "Vancouver, BC",
    "Winnipeg, MB",
  ],
};

export const priceCitiesIn = (countryCode: string): readonly string[] => PRICE_CITIES[countryCode] ?? [];
export const ALL_PRICE_CITIES = Object.values(PRICE_CITIES).flat();

/** Nothing when prices are off, or when the household has since moved to another country. */
export const priceCityOf = (household: { countryCode: string; priceCity: string | null }) =>
  priceCitiesIn(household.countryCode).find((city) => city === household.priceCity);
