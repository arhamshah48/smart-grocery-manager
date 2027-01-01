import { z } from "zod";
import { ALL_PRICE_CITIES } from "@/constants/price-cities";

/** Empty turns store prices off. Any other city would get another city's prices without a warning. */
export const priceCitySchema = z.object({
  city: z
    .string()
    .refine((city) => city === "" || ALL_PRICE_CITIES.includes(city), "Choose a city from the list."),
});
