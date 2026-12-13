/**
 * The page promises that a line is never priced on a guess, and that an invoice which
 * does not add up says so. The failure paths come first, because a reader whose
 * set-aside list is always empty proves nothing about the lines it did price.
 */
import { describe, expect, it } from "vitest";
import { normalize } from "./normalize.js";
import { readInvoice } from "./read-invoice.js";
import { SAMPLE_RAW } from "./sample.js";
import type { RawInvoice, RawLine } from "./types.js";
import { LB_PER_KG } from "./units.js";

const inv = (lines: RawLine[], extra: Partial<RawInvoice> = {}) =>
  normalize({ supplier: "Test", total: "", lines, ...extra });
const one = (line: RawLine) => readInvoice(inv([{ code: "", cases: 1, lineTotal: "10.00", ...line }]));

describe("doubtful lines go aside, with a reason, and never into a price", () => {
  it.each<[string, RawLine, string, string]>([
    ["no pack printed", { description: "parsley", pack: "" }, "no pack", "no-pack"],
    ["a pack that names no quantity", { description: "lemons", pack: "banana box" }, "banana box", "unreadable-pack"],
    ["a case of unknown size", { description: "x", pack: "CS" }, "CS", "unreadable-pack"],
    ["a credit", { description: "x", pack: "5 kg", lineTotal: "(12.00)" }, "credit", "credit"],
    ["a missing amount", { description: "x", pack: "5 kg", lineTotal: "" }, "no line amount", "no-amount"],
    ["no quantity", { description: "x", pack: "5 kg", cases: 0 }, "no quantity", "no-quantity"],
    ["a quantity that is not a number", { description: "x", pack: "5 kg", cases: "two" }, "no quantity", "no-quantity"],
    ["billed at zero", { description: "x", pack: "5 kg", lineTotal: "0.00" }, "zero", "zero"],
    [
      "a misread pack ($0.01/kg)",
      { description: "x", pack: "5 x 2500 kg", lineTotal: "10.00" },
      "misread",
      "implausible",
    ],
    ["$5,000/kg", { description: "x", pack: "2 g", lineTotal: "10.00" }, "misread", "implausible"],
    ["$0.10/L", { description: "x", pack: "100 L", lineTotal: "10.00" }, "misread", "implausible"],
  ])("%s", (_name, line, words, kind) => {
    const r = one(line);
    expect(r.priced).toHaveLength(0);
    expect(r.aside).toHaveLength(1);
    expect(r.aside[0]?.reason).toContain(words);
    expect(r.aside[0]?.kind).toBe(kind);
  });

  it("an aside line is never also priced", () => {
    const r = one({ description: "x", pack: "" });
    expect(r.priced.length).toBe(0);
    expect(r.counts.aside).toBe(1);
  });

  it("each lines have no plausibility range: a stockpot is fine", () => {
    const r = one({ description: "stockpot", pack: "1 EA", lineTotal: "900.00" });
    expect(r.priced[0]?.unit).toMatchObject({ base: "ea", label: "each", cents: 90000, perLbCents: null });
  });

  it("the misread message shows the figure it worked out", () => {
    expect(one({ description: "x", pack: "2 g", lineTotal: "10.00" }).aside[0]?.reason).toBe(
      "works out to $5,000.00/kg, which is almost certainly a misread pack",
    );
  });

  it("the edges of the plausible range are priced", () => {
    expect(one({ description: "x", pack: "50 kg", lineTotal: "10.00" }).priced).toHaveLength(1); // $0.20/kg
    expect(one({ description: "x", pack: "1 kg", lineTotal: "400.00" }).priced).toHaveLength(1); // $400/kg
    expect(one({ description: "x", pack: "1 kg", lineTotal: "400.01" }).aside).toHaveLength(1);
  });
});

describe("an invoice that does not add up says so", () => {
  const off = readInvoice(
    inv(
      [
        { description: "a", pack: "5 kg", cases: 1, lineTotal: "50.00" },
        { description: "b", pack: "2 kg", cases: 1, lineTotal: "20.00" },
      ],
      { subtotal: "82.00", total: "90.00" },
    ),
  );
  const single = (extra: Partial<RawInvoice>) =>
    readInvoice(inv([{ description: "a", pack: "1 kg", cases: 1, lineTotal: "5.00" }], extra)).check;

  it("lines $70 vs subtotal $82 does not add up", () => {
    expect(off.check).toMatchObject({ status: "does-not-add-up", differenceCents: -1200 });
  });
  it("it is checked against the subtotal, not the total", () => {
    expect(off.check).toMatchObject({ basis: "subtotal" });
  });
  it("with no subtotal it falls back to the total", () => {
    expect(single({ total: "5.00" })).toMatchObject({ basis: "total", status: "adds-up" });
  });
  it("with nothing printed it claims nothing", () => {
    expect(single({}).status).toBe("nothing-to-check");
  });
  it("a one cent rounding difference is tolerated", () => {
    expect(single({ subtotal: "5.01" }).status).toBe("adds-up");
  });
  it("two cents is not", () => {
    expect(single({ subtotal: "5.02" }).status).toBe("does-not-add-up");
  });
  it("aside lines still count toward the sum, credits subtract", () => {
    const r = readInvoice(
      inv(
        [
          { description: "a", pack: "1 kg", cases: 1, lineTotal: "10.00" },
          { description: "b", pack: "", cases: 1, lineTotal: "5.00" },
          { description: "c", pack: "1 kg", cases: 1, lineTotal: "(2.00)" },
        ],
        { subtotal: "13.00" },
      ),
    );
    expect(r.check).toMatchObject({ status: "adds-up", linesCents: 1300 });
  });
});

describe("the arithmetic, on the prepared example", () => {
  const s = readInvoice(normalize(SAMPLE_RAW));
  const row = (code: string) => {
    const r = s.priced.find((p) => p.code === code);
    if (!r) throw new Error(`no priced row ${code}`);
    return r;
  };
  const near = (cents: number, dollars: number) => Math.abs(cents - dollars * 100) < 0.5;

  it("the example adds up to its own subtotal", () => {
    expect(s.check.status).toBe("adds-up");
  });
  it.each([
    ["mozzarella 4 cases of 5 x 2.5 kg for $472.50 is $9.45/kg", "104417", 9.45],
    ["butter 36 x 454 g for $198.72 is $12.16/kg", "410022", 12.16],
    ["crushed tomato 6/100 oz for $52.20 is $3.07/kg", "610045", 3.07],
    ["salmon 6.82 of KG for $167.09 is $24.50/kg", "802211", 24.5],
    ["flour 2 x 20 kg for $76.00 is $1.90/kg", "220981", 1.9],
    ["chicken 10 x 4 kg for $536.00 is $13.40/kg", "318840", 13.4],
  ])("%s", (_name, code, dollars) => {
    expect(near(row(code).unit.cents, dollars)).toBe(true);
  });
  it("canola 3 x 16 L for $104.85 is $2.18/L", () => {
    expect(near(row("512330").unit.cents, 2.18)).toBe(true);
    expect(row("512330").unit.label).toBe("L");
  });
  it("avocados are priced each, not per kg", () => {
    expect(row("701190").unit.base).toBe("ea");
    expect(row("701190").unit.perLbCents).toBeNull();
    expect(near(row("701190").unit.cents, 1.3125)).toBe(true);
  });
  it("per lb is per kg times 0.4536", () => {
    const u = row("104417").unit;
    expect(Math.abs((u.perLbCents ?? 0) - u.cents * LB_PER_KG)).toBeLessThan(1e-9);
    expect(u.quantityLb).toBeCloseTo(50 / LB_PER_KG, 9);
  });
  it("parsley and lemons are set aside", () => {
    expect(
      s.aside
        .map((a) => a.code)
        .sort()
        .join(),
    ).toBe("905513,906120");
  });
  it("every line is either priced or aside", () => {
    expect(s.counts.priced + s.counts.aside).toBe(SAMPLE_RAW.lines.length);
    expect(s.counts).toEqual({ lines: 10, priced: 8, aside: 2 });
  });
  it("rows keep their place on the invoice", () => {
    expect(s.priced.map((p) => p.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(s.aside.map((a) => a.n)).toEqual([9, 10]);
  });
  it("carries the header through", () => {
    expect(s).toMatchObject({
      supplier: "Pacific Foodservice",
      invoiceNumber: "PF-204417",
      date: "2026-10-02",
      currency: "CAD",
      totalCents: 189446,
    });
  });
});

describe("property: every line lands in exactly one list", () => {
  const packs = ["", "KG", "5 x 2.5 KG", "banana box", "CS", "12x1L", "48 CT", "6/100 OZ", "2 g", "1 GAL"];
  const totals = ["", "0.00", "(4.00)", "12.50", "1,234.56", "3.50-", "abc"];
  const cases = [0, 1, 2.5, -1, Number.NaN];
  const lines: RawLine[] = [];
  for (const pack of packs)
    for (const lineTotal of totals) for (const c of cases) lines.push({ description: "x", pack, lineTotal, cases: c });

  it(`holds for ${lines.length} generated lines`, () => {
    const r = readInvoice(inv(lines));
    expect(r.priced.length + r.aside.length).toBe(lines.length);
    const seen = new Set([...r.priced, ...r.aside].map((row) => row.n));
    expect(seen.size).toBe(lines.length);
    for (const p of r.priced) {
      expect(p.lineTotalCents).toBeGreaterThan(0);
      expect(Number.isFinite(p.unit.cents)).toBe(true);
      expect(p.unit.cents).toBeGreaterThan(0);
    }
    for (const a of r.aside) expect(a.reason.length).toBeGreaterThan(0);
  });
});
