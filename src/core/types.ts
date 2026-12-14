/**
 * The shapes that cross the core. Plain types, no runtime: the zod schemas that check
 * untrusted data against them live at the boundaries (server/schema.ts, src/app/api.ts).
 */

/** One line as the model transcribed it: every amount is the string printed on the page. */
export interface RawLine {
  code?: string | null;
  description?: string | null;
  pack?: string | null;
  cases?: number | string | null;
  lineTotal?: string | number | null;
}

/** The whole transcription, exactly as the model returned it. */
export interface RawInvoice {
  isInvoice?: boolean | null;
  supplier?: string | null;
  invoiceNumber?: string | null;
  date?: string | null;
  currency?: string | null;
  subtotal?: string | number | null;
  total?: string | number | null;
  lines?: readonly RawLine[] | null;
}

/** A line after normalize(): money is integer cents, and nothing else has been decided. */
export interface InvoiceLine {
  code: string | null;
  description: string;
  pack: string | null;
  cases: number;
  lineTotalCents: number | null;
}

export interface Invoice {
  isInvoice: boolean;
  id: string | null;
  supplier: string | null;
  date: string | null;
  currency: string;
  subtotalCents: number | null;
  totalCents: number | null;
  lines: InvoiceLine[];
}

/** Everything resolves to kilograms, litres or each. */
export type BaseUnit = "kg" | "l" | "ea";

export interface UnitPrice {
  base: BaseUnit;
  label: string;
  /** Price per base unit, in cents. Fractional on purpose: rounding happens only on display. */
  cents: number;
  /** The same price per pound. Weight lines only. */
  perLbCents: number | null;
  /** How much product the line bought, in base units. */
  quantity: number;
  quantityLb: number | null;
}

/** Why a line was read but not priced. The kind is for the page; the reason is the sentence. */
export type AsideKind = "no-amount" | "credit" | "zero" | "no-pack" | "no-quantity" | "unreadable-pack" | "implausible";

interface RowBase {
  n: number;
  code: string | null;
  description: string;
  pack: string | null;
  cases: number;
  lineTotalCents: number | null;
}

export interface PricedRow extends RowBase {
  unit: UnitPrice;
}

export interface AsideRow extends RowBase {
  kind: AsideKind;
  reason: string;
}

export type Check =
  | { status: "nothing-to-check"; linesCents: number }
  | {
      status: "adds-up" | "does-not-add-up";
      linesCents: number;
      statedCents: number;
      basis: "subtotal" | "total";
      differenceCents: number;
    };

export interface InvoiceReading {
  supplier: string | null;
  invoiceNumber: string | null;
  date: string | null;
  currency: string;
  totalCents: number | null;
  priced: PricedRow[];
  aside: AsideRow[];
  check: Check;
  counts: { lines: number; priced: number; aside: number };
}

/** What /api/read answers: a reading, where it came from, and why if it is not yours. */
export interface ReadResult extends InvoiceReading {
  source: "live" | "prepared";
  notice: string | null;
}
