/**
 * Unit normalization.
 *
 * This is the unglamorous half of the whole idea, and the place a cost tracker
 * actually dies. One supplier bills mozzarella as "5 x 2.5 KG CS", the next as
 * "CASE 25 LB", a third as "EA". Until those three become one number per kilogram,
 * every comparison between them is noise wearing the costume of a finding.
 *
 * Nothing here is allowed to touch a language model. A model that quietly turns
 * pounds into kilograms the wrong way produces a confident sentence about money
 * that is wrong, and one of those costs more trust than the whole system earns.
 */
import type { BaseUnit } from "./types.js";

export const LB_PER_KG = 0.45359237;

interface Conversion {
  base: BaseUnit;
  factor: number;
}

/** Every unit we accept, and how it maps to kilograms, litres or each. */
export const CONVERSIONS: Readonly<Record<string, Conversion>> = {
  kg: { base: "kg", factor: 1 },
  kgs: { base: "kg", factor: 1 },
  g: { base: "kg", factor: 0.001 },
  gr: { base: "kg", factor: 0.001 },
  lb: { base: "kg", factor: LB_PER_KG },
  lbs: { base: "kg", factor: LB_PER_KG },
  "#": { base: "kg", factor: LB_PER_KG },
  oz: { base: "kg", factor: 0.0283495231 },
  l: { base: "l", factor: 1 },
  lt: { base: "l", factor: 1 },
  ltr: { base: "l", factor: 1 },
  litre: { base: "l", factor: 1 },
  ml: { base: "l", factor: 0.001 },
  gal: { base: "l", factor: 3.785411784 }, // US gallon: what Canadian foodservice invoices actually quote
  ea: { base: "ea", factor: 1 },
  each: { base: "ea", factor: 1 },
  ct: { base: "ea", factor: 1 },
  pc: { base: "ea", factor: 1 },
  pcs: { base: "ea", factor: 1 },
  dz: { base: "ea", factor: 12 },
  doz: { base: "ea", factor: 12 },
  dozen: { base: "ea", factor: 12 },
};

export const BASE_LABEL: Readonly<Record<BaseUnit, string>> = { kg: "kg", l: "L", ea: "each" };

export class UnitError extends Error {
  override name = "UnitError";
}

export interface Pack {
  count: number;
  size: number;
  unit: string;
}

function conversion(unit: string | undefined): Conversion | null {
  return unit !== undefined && Object.hasOwn(CONVERSIONS, unit) ? (CONVERSIONS[unit] ?? null) : null;
}

/**
 * Parse a pack description into { count, size, unit }.
 *
 * Handles the shapes that actually turn up on BC foodservice invoices:
 *   "5 x 2.5 kg"  "6/4 L"  "CS 25 LB"  "2.5KG"  "24 ct"  "12x1L"  "KG"
 *
 * Returns null rather than guessing. A pack string we cannot read must become a
 * visible gap, not a silent assumption: an unreadable pack that is quietly treated
 * as "1 each" turns a $90 case into a $90 unit price and invents a crisis.
 */
export function parsePack(text: string | null | undefined): Pack | null {
  if (!text) return null;
  const s = String(text).toLowerCase().replace(/,/g, " ").trim();

  // "5 x 2.5 kg" / "6/4 l" / "12x1l": a count of inner packs, each of some size.
  const multi = s.match(/(\d+(?:\.\d+)?)\s*(?:x|\/)\s*(\d+(?:\.\d+)?)\s*([a-z#]+)/);
  if (multi) {
    const [, count, size, unit] = multi;
    if (!conversion(unit) || unit === undefined) return null;
    return { count: Number(count), size: Number(size), unit };
  }

  // "25 lb" / "2.5kg" / "24 ct": a single pack of some size.
  const single = s.match(/(\d+(?:\.\d+)?)\s*([a-z#]+)/);
  if (single) {
    const [, size, unit] = single;
    if (!conversion(unit) || unit === undefined) return null;
    return { count: 1, size: Number(size), unit };
  }

  // "KG" / "LB" / "EA" with no number: the unit-of-measure column on a catch-weight
  // or per-each line, where the quantity billed is itself the weight or the count.
  // "12.4" of "KG" is 12.4 kg. Only a bare known unit qualifies; "CS" or "box" still
  // returns null, because a case of unknown size is exactly the guess we refuse to make.
  const bare = s.match(/^(?:per\s+)?([a-z#]+)$/)?.[1];
  if (bare && conversion(bare)) return { count: 1, size: 1, unit: bare };

  return null;
}

/** How much, in base units, one case of this pack contains. */
export function packBaseQuantity(pack: Pack | null): { quantity: number; base: BaseUnit } | null {
  const conv = pack ? conversion(pack.unit) : null;
  if (!pack || !conv) return null;
  return { quantity: pack.count * pack.size * conv.factor, base: conv.base };
}

export interface UnitCost {
  unitCostCents: number;
  baseQuantity: number;
  base: BaseUnit;
}

/**
 * The number the whole layer exists to produce: cost per base unit, in cents.
 *
 * Takes the line exactly as it appears on the invoice (cases ordered, pack
 * description, line total) and returns cents per kg, per litre or per each. Throws
 * rather than returning a wrong number, because a caller that silently swallows
 * this would publish the wrong one.
 */
export function unitCost({
  cases,
  pack,
  lineTotalCents,
}: {
  cases: number;
  pack: string | Pack | null;
  lineTotalCents: number;
}): UnitCost {
  const parsed = typeof pack === "string" ? parsePack(pack) : pack;
  if (!parsed) throw new UnitError(`unreadable pack: ${JSON.stringify(pack)}`);

  const per = packBaseQuantity(parsed);
  if (!per || !(per.quantity > 0)) throw new UnitError(`pack has no quantity: ${JSON.stringify(pack)}`);
  if (!(cases > 0)) throw new UnitError("line has no case count");

  const totalBase = per.quantity * cases;
  return { unitCostCents: lineTotalCents / totalBase, baseQuantity: totalBase, base: per.base };
}
