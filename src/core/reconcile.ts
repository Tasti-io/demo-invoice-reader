/**
 * Do the lines add up to what the invoice says they add up to?
 *
 * Against the goods subtotal where one is printed, otherwise the total. A one cent
 * tolerance for rounding on the supplier's side, and no more. A misread digit shows
 * up here, on the page, instead of as a confident wrong price.
 */
import type { Check, Invoice } from "./types.js";

export const TOLERANCE_CENTS = 1;

export function reconcile(invoice: Pick<Invoice, "lines" | "subtotalCents" | "totalCents">): Check {
  const linesCents = invoice.lines.reduce((sum, l) => sum + (l.lineTotalCents ?? 0), 0);
  const statedCents = invoice.subtotalCents ?? invoice.totalCents;
  if (statedCents == null) return { status: "nothing-to-check", linesCents };
  const differenceCents = linesCents - statedCents;
  return {
    status: Math.abs(differenceCents) <= TOLERANCE_CENTS ? "adds-up" : "does-not-add-up",
    linesCents,
    statedCents,
    basis: invoice.subtotalCents != null ? "subtotal" : "total",
    differenceCents,
  };
}
