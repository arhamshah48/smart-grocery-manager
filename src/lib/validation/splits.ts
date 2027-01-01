import { z } from "zod";
import { optionalDate, optionalPrice, optionalText } from "./inventory";

export const splitSchema = z.object({
  storeName: optionalText(80),
  billedOn: optionalDate.pipe(z.string("Enter the day.")),
  total: optionalPrice
    .pipe(z.number("Enter the total."))
    .refine((total) => total > 0, "Enter more than zero."),
  people: z
    .array(z.uuid())
    .max(100)
    .refine((ids) => new Set(ids).size > 1, "Choose at least two people."),
});
export type SplitDetails = z.output<typeof splitSchema>;
