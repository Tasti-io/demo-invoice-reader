import { describe, expect, it } from "vitest";
import { LB_PER_KG, packBaseQuantity, parsePack, UnitError, unitCost } from "./units.js";

describe("parsePack", () => {
  it.each([
    ["5 x 2.5 KG", { count: 5, size: 2.5, unit: "kg" }],
    ["6/4 L", { count: 6, size: 4, unit: "l" }],
    ["12x1L", { count: 12, size: 1, unit: "l" }],
    ["36 x 454 G", { count: 36, size: 454, unit: "g" }],
    ["6/100 OZ", { count: 6, size: 100, unit: "oz" }],
    ["CS 25 LB", { count: 1, size: 25, unit: "lb" }],
    ["2.5KG", { count: 1, size: 2.5, unit: "kg" }],
    ["24 ct", { count: 1, size: 24, unit: "ct" }],
    ["4 GAL", { count: 1, size: 4, unit: "gal" }],
    ["KG", { count: 1, size: 1, unit: "kg" }],
    ["per lb", { count: 1, size: 1, unit: "lb" }],
    ["2 DOZ", { count: 1, size: 2, unit: "doz" }],
  ] as const)("reads %s", (text, expected) => {
    expect(parsePack(text)).toEqual(expected);
  });

  it.each(["CS", "banana box", "", "CASE", "5 x 2 boxes", "12 bunches"])("refuses to guess at %j", (text) => {
    expect(parsePack(text)).toBeNull();
  });

  it("returns null for nothing at all", () => {
    expect(parsePack(null)).toBeNull();
    expect(parsePack(undefined)).toBeNull();
  });

  it("does not treat inherited object keys as units", () => {
    expect(parsePack("3 constructor")).toBeNull();
    expect(parsePack("tostring")).toBeNull();
  });

  it("4/5 LB is twenty pounds", () => {
    const p = parsePack("4/5 LB");
    expect(p).not.toBeNull();
    expect((p?.count ?? 0) * (p?.size ?? 0)).toBeCloseTo(20, 9);
  });
});

describe("packBaseQuantity", () => {
  it("converts pounds, ounces, millilitres and dozens to base units", () => {
    expect(packBaseQuantity(parsePack("25 LB"))?.quantity).toBeCloseTo(25 * LB_PER_KG, 9);
    expect(packBaseQuantity(parsePack("6/100 OZ"))?.quantity).toBeCloseTo(600 * 0.0283495231, 9);
    expect(packBaseQuantity(parsePack("12 x 500 ML"))).toEqual({ quantity: 6, base: "l" });
    expect(packBaseQuantity(parsePack("2 DZ"))).toEqual({ quantity: 24, base: "ea" });
  });
});

describe("unitCost", () => {
  it("a bare KG means the quantity is the weight", () => {
    expect(unitCost({ cases: 2.5, pack: "KG", lineTotalCents: 1000 }).unitCostCents).toBe(400);
  });

  it("multiplies cases by the pack before dividing", () => {
    const u = unitCost({ cases: 4, pack: "5 x 2.5 KG", lineTotalCents: 47250 });
    expect(u.baseQuantity).toBe(50);
    expect(u.unitCostCents).toBe(945);
    expect(u.base).toBe("kg");
  });

  it("throws rather than returning a wrong number", () => {
    expect(() => unitCost({ cases: 1, pack: "banana box", lineTotalCents: 100 })).toThrow(UnitError);
    expect(() => unitCost({ cases: 0, pack: "5 kg", lineTotalCents: 100 })).toThrow(UnitError);
    expect(() => unitCost({ cases: 1, pack: "0 kg", lineTotalCents: 100 })).toThrow(UnitError);
    expect(() => unitCost({ cases: Number.NaN, pack: "1 kg", lineTotalCents: 100 })).toThrow(UnitError);
  });

  it("accepts an already parsed pack", () => {
    expect(unitCost({ cases: 2, pack: { count: 1, size: 1, unit: "l" }, lineTotalCents: 300 }).unitCostCents).toBe(150);
  });
});
