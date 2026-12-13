import { describe, expect, it } from "vitest";
import { formatCents, formatQuantity, toCents } from "./money.js";
import { normalize } from "./normalize.js";

describe("toCents", () => {
  it.each<[string | number | null | undefined, number | null]>([
    ["1,284.55", 128455],
    ["$12.40", 1240],
    ["12", 1200],
    [12.4, 1240],
    ["(3.50)", -350],
    ["3.50-", -350],
    ["-3.50", -350],
    ["CAD 1,000.00", 100000],
    ["0.1", 10],
    ["", null],
    ["n/a", null],
    [null, null],
    [undefined, null],
  ])("%j is %j cents", (printed, cents) => {
    expect(toCents(printed)).toBe(cents);
  });

  it("never produces fractional cents", () => {
    for (const s of ["0.005", "1.015", "19.999", "1,234.567"]) expect(Number.isInteger(toCents(s))).toBe(true);
  });
});

describe("formatCents", () => {
  it.each<[number | null, string]>([
    [128455, "$1,284.55"],
    [-350, "-$3.50"],
    [945, "$9.45"],
    [217.1875, "$2.17"],
    [0, "$0.00"],
    [null, ""],
  ])("%j reads %j", (cents, text) => {
    expect(formatCents(cents)).toBe(text);
  });
});

describe("formatQuantity", () => {
  it("keeps whole numbers whole and trims fractions to three places", () => {
    expect(formatQuantity(4)).toBe("4");
    expect(formatQuantity(6.82)).toBe("6.82");
    expect(formatQuantity(110.23113109)).toBe("110.231");
  });
});

describe("normalize", () => {
  it("isInvoice false means not an invoice", () => {
    expect(
      normalize({ isInvoice: false, lines: [{ description: "x", pack: "1 kg", cases: 1, lineTotal: "1" }] }).isInvoice,
    ).toBe(false);
  });
  it("no lines means not an invoice", () => {
    expect(normalize({ supplier: "x", lines: [] }).isInvoice).toBe(false);
    expect(normalize(null).isInvoice).toBe(false);
  });
  it("money becomes integer cents, the subtotal kept apart from the total", () => {
    const n = normalize({ subtotal: "1,881.96", total: "1,894.46", lines: [{ description: "x", lineTotal: "1" }] });
    expect(n.subtotalCents).toBe(188196);
    expect(n.totalCents).toBe(189446);
  });
  it("empty strings become nulls, and the currency defaults to CAD", () => {
    const n = normalize({ invoiceNumber: "", supplier: "", date: "", lines: [{ code: "", pack: "", cases: "2" }] });
    expect(n).toMatchObject({ id: null, supplier: null, date: null, currency: "CAD", subtotalCents: null });
    expect(n.lines[0]).toEqual({ code: null, description: "", pack: null, cases: 2, lineTotalCents: null });
  });
});
