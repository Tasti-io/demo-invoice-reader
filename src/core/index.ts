/** The core's public surface. Pure: no I/O, no clock, no network. */
export { ASIDE, ASIDE_LABEL } from "./aside.js";
export { formatCents, formatQuantity, toCents } from "./money.js";
export { normalize } from "./normalize.js";
export { PLAUSIBLE, priceLine } from "./pricing.js";
export { readInvoice } from "./read-invoice.js";
export { reconcile, TOLERANCE_CENTS } from "./reconcile.js";
export { SAMPLE_RAW } from "./sample.js";
export type * from "./types.js";
export { BASE_LABEL, LB_PER_KG, packBaseQuantity, parsePack, UnitError, unitCost } from "./units.js";
