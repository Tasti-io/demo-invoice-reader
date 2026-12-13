/**
 * The reasons a line is read but not priced, in the words the page shows.
 *
 * Kept in one place so the page, the tests and the README all say the same thing,
 * and so adding a reason means adding it here, with a kind the page can label.
 */
import { formatCents } from "./money.js";
import type { AsideKind } from "./types.js";

export interface Aside {
  kind: AsideKind;
  reason: string;
}

export const ASIDE = {
  noAmount: (): Aside => ({ kind: "no-amount", reason: "no line amount could be read" }),
  credit: (): Aside => ({ kind: "credit", reason: "a credit, not a purchase" }),
  zero: (): Aside => ({ kind: "zero", reason: "billed at zero" }),
  noPack: (): Aside => ({ kind: "no-pack", reason: "no pack size printed, so there is nothing to divide by" }),
  noQuantity: (): Aside => ({ kind: "no-quantity", reason: "no quantity printed" }),
  unreadablePack: (pack: string): Aside => ({
    kind: "unreadable-pack",
    reason: `pack "${pack}" does not say how much is in it`,
  }),
  implausible: (cents: number, label: string): Aside => ({
    kind: "implausible",
    reason: `works out to ${formatCents(Math.abs(cents))}/${label}, which is almost certainly a misread pack`,
  }),
} as const;

/** A short label per kind, for the chip beside each aside line. */
export const ASIDE_LABEL: Readonly<Record<AsideKind, string>> = {
  "no-amount": "No amount",
  credit: "Credit",
  zero: "Zero",
  "no-pack": "No pack",
  "no-quantity": "No quantity",
  "unreadable-pack": "Unreadable pack",
  implausible: "Likely misread",
};
