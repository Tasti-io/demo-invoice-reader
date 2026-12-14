/**
 * One invoice in, the page's view of it out.
 *
 * Every number on the page comes from here, in plain arithmetic, after the model has
 * finished. Two lists come out, and the split between them is the point:
 *
 *   priced   lines we could turn into a price per kilogram, litre or each, with the
 *            working shown (how much product the line bought, in base units)
 *   aside    lines we could not, each with the reason in words
 */
import { priceLine } from "./pricing.js";
import { reconcile } from "./reconcile.js";
import type { AsideRow, Invoice, InvoiceReading, PricedRow } from "./types.js";

export function readInvoice(invoice: Invoice): InvoiceReading {
  const priced: PricedRow[] = [];
  const aside: AsideRow[] = [];

  invoice.lines.forEach((line, i) => {
    const row = {
      n: i + 1,
      code: line.code,
      description: line.description,
      pack: line.pack,
      cases: line.cases,
      lineTotalCents: line.lineTotalCents,
    };
    const result = priceLine(line);
    if (result.ok) priced.push({ ...row, unit: result.unit });
    else aside.push({ ...row, kind: result.kind, reason: result.reason });
  });

  return {
    supplier: invoice.supplier,
    invoiceNumber: invoice.id,
    date: invoice.date,
    currency: invoice.currency,
    totalCents: invoice.totalCents,
    priced,
    aside,
    check: reconcile(invoice),
    counts: { lines: invoice.lines.length, priced: priced.length, aside: aside.length },
  };
}
