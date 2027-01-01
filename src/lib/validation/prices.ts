import { z } from "zod";
import { ALL_PRICE_CITIES } from "@/constants/price-cities";

/** The same limit as a name on a shopping list, because that is where most of them come from. */
export const priceAlertSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Write what to watch, such as olive oil.")
    .max(80, "Use 80 characters or fewer."),
});

/** Empty turns store prices off. Any other city would get another city's prices without a warning. */
export const priceCitySchema = z.object({
  city: z
    .string()
    .refine((city) => city === "" || ALL_PRICE_CITIES.includes(city), "Choose a city from the list."),
});
