/**
 * One line in, either a price per base unit or a reason it has none.
 *
 * A line is never priced on a guess. No pack printed, a pack we cannot read, a
 * credit, a missing amount, or a result so far outside what food costs that the
 * pack was almost certainly misread: each of those goes aside, where the visitor
 * can see it, instead of into a number that looks confident.
 */
import { ASIDE, type Aside } from "./aside.js";
import type { BaseUnit, InvoiceLine, UnitPrice } from "./types.js";
import { BASE_LABEL, LB_PER_KG, type UnitCost, UnitError, unitCost } from "./units.js";

/**
 * Plausible price range per base unit, in cents. Outside it the pack was very likely
 * misread ("5 x 2.5" read as "52.5"), so the line is set aside with that reason. Wide
 * on purpose: saffron and caviar exist, and a false alarm here costs one line in the
 * aside list, not a wrong number. "Each" gets no range: an each can be a lemon or a stockpot.
 */
export const PLAUSIBLE: Readonly<Partial<Record<BaseUnit, { min: number; max: number }>>> = {
  kg: { min: 20, max: 40_000 },
  l: { min: 20, max: 20_000 },
};

export type LinePrice = { ok: true; unit: UnitPrice } | ({ ok: false } & Aside);

const aside = (a: Aside): LinePrice => ({ ok: false, ...a });

export function priceLine(line: InvoiceLine): LinePrice {
  const total = line.lineTotalCents;
  if (total == null) return aside(ASIDE.noAmount());
  if (total < 0) return aside(ASIDE.credit());
  if (total === 0) return aside(ASIDE.zero());
  if (!line.pack) return aside(ASIDE.noPack());
  if (!(line.cases > 0)) return aside(ASIDE.noQuantity());

  let u: UnitCost;
  try {
    u = unitCost({ cases: line.cases, pack: line.pack, lineTotalCents: total });
  } catch (err) {
    if (!(err instanceof UnitError)) throw err;
    return aside(ASIDE.unreadablePack(line.pack));
  }

  const label = BASE_LABEL[u.base];
  const range = PLAUSIBLE[u.base];
  if (range && (u.unitCostCents < range.min || u.unitCostCents > range.max)) {
    return aside(ASIDE.implausible(u.unitCostCents, label));
  }

  const weight = u.base === "kg";
  return {
    ok: true,
    unit: {
      base: u.base,
      label,
      cents: u.unitCostCents,
      // The same figure per pound, for kitchens that think in pounds. Weight only.
      perLbCents: weight ? u.unitCostCents * LB_PER_KG : null,
      quantity: u.baseQuantity,
      quantityLb: weight ? u.baseQuantity / LB_PER_KG : null,
    },
  };
}
