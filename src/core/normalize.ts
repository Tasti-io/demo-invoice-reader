/**
 * Raw transcription to our invoice shape. Pure: no model, no network.
 *
 * The live read and the prepared example both come through here, so the fallback
 * exercises the same code as a live read instead of a parallel copy of it.
 *
 * The goods subtotal is kept apart from the total, because the total carries
 * freight, surcharges, deposits and tax, which are deliberately not lines;
 * reconciling against it would fail on almost every real invoice and teach
 * everyone to ignore the warning.
 */
import { toCents } from "./money.js";
import type { Invoice, InvoiceLine, RawInvoice } from "./types.js";

const text = (v: unknown): string | null => (v == null || v === "" ? null : String(v));

export function normalize(raw: RawInvoice | null | undefined): Invoice {
  const lines: InvoiceLine[] = (raw?.lines ?? []).map((l) => ({
    code: text(l?.code),
    description: String(l?.description ?? ""),
    pack: text(l?.pack),
    cases: Number(l?.cases),
    lineTotalCents: toCents(l?.lineTotal),
  }));

  return {
    isInvoice: raw?.isInvoice !== false && lines.length > 0,
    id: text(raw?.invoiceNumber),
    supplier: text(raw?.supplier),
    date: text(raw?.date),
    currency: text(raw?.currency) ?? "CAD",
    subtotalCents: toCents(raw?.subtotal || null),
    totalCents: toCents(raw?.total || null),
    lines,
  };
}
