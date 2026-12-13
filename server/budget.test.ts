import { describe, expect, it } from "vitest";
import {
  callerAddress,
  checkFile,
  createBudget,
  type Env,
  LIMITS,
  liveReadsEnabled,
  pdfPages,
  sniff,
} from "./budget.js";

const enc = new TextEncoder();
const bytes = (s: string) => enc.encode(s);
const PDF = bytes("%PDF-1.7\n1 0 obj <</Type /Pages /Count 1>>\n2 0 obj <</Type /Page>>\n");

describe("the file itself", () => {
  it("a renamed text file is refused", () => {
    expect(checkFile(bytes("hello, this is not a pdf")).refused).toBeTruthy();
  });
  it("an empty upload is refused", () => {
    expect(checkFile(new Uint8Array(0)).refused).toBe("no file arrived");
  });
  it("an oversized file is refused", () => {
    const big = new Uint8Array(PDF.length + LIMITS.maxBytes);
    big.set(PDF);
    expect(checkFile(big).refused).toMatch(/demo reads up to 4 MB/);
  });
  it("a long PDF is refused", () => {
    const long = bytes(`%PDF-1.7 ${"<</Type /Page>> ".repeat(LIMITS.maxPdfPages + 1)}`);
    expect(checkFile(long).refused).toBe("that PDF has 7 pages; the demo reads up to 6");
  });
  it("/Pages is not counted as a page", () => {
    expect(pdfPages(PDF)).toBe(1);
  });
  it("a PDF is recognised by its bytes", () => {
    expect(sniff(PDF)).toBe("application/pdf");
  });
  it("a JPEG is recognised by its bytes", () => {
    expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe("image/jpeg");
  });
  it("a PNG is recognised by its bytes", () => {
    expect(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
  });
  it("a WebP is recognised by its bytes", () => {
    expect(sniff(bytes("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
  });
  it("a small PDF is accepted", () => {
    expect(checkFile(PDF)).toEqual({ mediaType: "application/pdf" });
  });
});

describe("spending guards", () => {
  const on: Env = { ANTHROPIC_API_KEY: "sk-ant-test" };

  it("a first read is allowed", () => {
    expect(createBudget({ env: () => on })("a")).toBeNull();
  });
  it("one address cannot keep going, a different address is unaffected", () => {
    const check = createBudget({ env: () => on });
    let last: string | null = null;
    for (let i = 0; i < LIMITS.perAddressPerHour + 1; i += 1) last = check("b");
    expect(last).toMatch(/4 invoices from one place this hour/);
    expect(check("c")).toBeNull();
  });
  it("the hourly limit resets after an hour", () => {
    let t = 0;
    const check = createBudget({ env: () => on, now: () => t });
    for (let i = 0; i < LIMITS.perAddressPerHour; i += 1) expect(check("d")).toBeNull();
    expect(check("d")).not.toBeNull();
    t += 3_600_001;
    expect(check("d")).toBeNull();
  });
  it("the instance stops for the day, then starts again", () => {
    let t = 0;
    const check = createBudget({ env: () => on, now: () => t });
    for (let i = 0; i < LIMITS.perInstancePerDay; i += 1) expect(check(`addr-${i}`)).toBeNull();
    expect(check("one-more")).toMatch(/share of invoices for today/);
    t += 86_400_001;
    expect(check("one-more")).toBeNull();
  });
  it("the kill switch stops live reads", () => {
    expect(createBudget({ env: () => ({ ...on, DEMO_LIVE_READS: "false" }) })("e")).toMatch(/off/);
  });
  it("no key means no live reads", () => {
    expect(createBudget({ env: () => ({}) })("f")).toMatch(/off/);
    expect(liveReadsEnabled({ DEMO_LIVE_READS: "true" })).toBe(false);
  });
});

describe("callerAddress", () => {
  it("takes the first hop", () => {
    expect(callerAddress(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe("203.0.113.9");
    expect(callerAddress(new Headers())).toBe("unknown");
  });
});
