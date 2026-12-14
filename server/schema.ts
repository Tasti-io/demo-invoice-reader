/**
 * The model's transcription is untrusted input. It is checked here before any of it
 * reaches the core, and only the fields the core reads survive.
 *
 * Deliberately forgiving about types the model sometimes varies (a quantity as "6.82"
 * instead of 6.82, a null instead of an empty string), and strict about shape: a reply
 * with no array of lines is not an invoice, whatever else it says.
 */
import { z } from "zod";
import type { RawInvoice } from "../src/core/types.js";

const printed = z.union([z.string(), z.number()]).nullish();
const words = z.string().nullish();

export const rawLineSchema = z.object({
  code: words,
  description: words,
  pack: words,
  cases: z.union([z.number(), z.string()]).nullish(),
  lineTotal: printed,
});

export const rawInvoiceSchema = z.object({
  isInvoice: z.boolean().nullish(),
  supplier: words,
  invoiceNumber: words,
  date: words,
  currency: words,
  subtotal: printed,
  total: printed,
  lines: z.array(rawLineSchema).max(500),
}) satisfies z.ZodType<RawInvoice>;

export type RawInvoiceInput = z.infer<typeof rawInvoiceSchema>;
