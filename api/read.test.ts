/**
 * The endpoint always answers with a working page, and nothing is kept.
 * No network: the model call is replaced with a stub per test.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readDocument } from "../server/anthropic.js";
import { createBudget, type Env, LIMITS } from "../server/budget.js";
import { SAMPLE_RAW } from "../src/core/sample.js";
import type { ReadResult } from "../src/core/types.js";
import { createHandler, type Deps, GET } from "./read.js";

const PDF = new TextEncoder().encode("%PDF-1.7\n1 0 obj <</Type /Pages /Count 1>>\n2 0 obj <</Type /Page>>\n");
const KEY: Env = { ANTHROPIC_API_KEY: "sk-ant-test" };

function handler({ env = {}, read }: { env?: Env; read?: Deps["read"] } = {}) {
  const getEnv = () => env;
  return createHandler({
    env: getEnv,
    checkBudget: createBudget({ env: getEnv }),
    read: read ?? (vi.fn(async () => ({ raw: SAMPLE_RAW, usage: null })) as Deps["read"]),
  });
}

async function call(
  handle: ReturnType<typeof createHandler>,
  { method = "POST", body, address = "z" }: { method?: string; body?: Uint8Array; address?: string } = {},
) {
  const res = await handle(
    new Request("http://localhost/api/read", {
      method,
      headers: { "x-forwarded-for": address },
      ...(body ? { body: body as BodyInit } : {}),
    }),
  );
  return { code: res.status, headers: res.headers, ...((await res.json()) as ReadResult & { error?: string }) };
}

const fetchReturning = (content: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify({ content }))) as unknown as typeof fetch;

describe("the endpoint always answers with a working page", () => {
  it("a wrong file gets the example and a notice", async () => {
    const r = await call(handler({ env: KEY }), { body: new TextEncoder().encode("not a pdf") });
    expect(r.code).toBe(200);
    expect(r.source).toBe("prepared");
    expect(r.notice).toContain("not read");
  });

  it("with live reads off, an upload gets the example and says so", async () => {
    const read = vi.fn();
    const r = await call(handler({ read: read as unknown as Deps["read"] }), { body: PDF });
    expect(r.source).toBe("prepared");
    expect(r.notice).toContain("off");
    expect(read).not.toHaveBeenCalled();
  });

  it("an unreachable model gets the example, not an error, and the internal error stays inside", async () => {
    const fetchImpl = (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    const r = await call(handler({ env: KEY, read: (o) => readDocument({ ...o, fetchImpl }) }), { body: PDF });
    expect(r.code).toBe(200);
    expect(r.source).toBe("prepared");
    expect(r.notice).toBe("the reader could not finish just now, so your file was not read");
    expect(r.notice).not.toContain("network down");
  });

  it("a slow model is reported as slow", async () => {
    const read = async () => {
      throw new DOMException("timed out", "TimeoutError");
    };
    const r = await call(handler({ env: KEY, read }), { body: PDF });
    expect(r.notice).toContain("took too long");
  });

  it("a document that is not an invoice gets the example and says why", async () => {
    const fetchImpl = fetchReturning([
      { type: "tool_use", input: { isInvoice: false, supplier: "", total: "", lines: [] } },
    ]);
    const r = await call(handler({ env: KEY, read: (o) => readDocument({ ...o, fetchImpl }) }), { body: PDF });
    expect(r.source).toBe("prepared");
    expect(r.notice).toContain("no invoice");
  });

  it("a good read comes back live", async () => {
    const fetchImpl = fetchReturning([{ type: "tool_use", input: SAMPLE_RAW }]);
    const r = await call(handler({ env: KEY, read: (o) => readDocument({ ...o, fetchImpl }) }), { body: PDF });
    expect(r.source).toBe("live");
    expect(r.notice).toBeNull();
    expect(r.priced.length).toBeGreaterThan(0);
  });

  it("the file goes to the model with its real type and the configured key", async () => {
    const read = vi.fn(async () => ({ raw: SAMPLE_RAW, usage: null }));
    await call(handler({ env: KEY, read }), { body: PDF });
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ mediaType: "application/pdf", apiKey: "sk-ant-test" }));
  });

  it("an oversized upload is stopped while it streams", async () => {
    const r = await call(handler({ env: KEY }), { body: new Uint8Array(LIMITS.maxBytes + 1) });
    expect(r.source).toBe("prepared");
    expect(r.notice).toBe("that file is over 4 MB, so it was not read");
  });

  it("the rate limit sends the example with a notice", async () => {
    const handle = handler({ env: KEY });
    let r = await call(handle, { body: PDF, address: "busy" });
    for (let i = 0; i < LIMITS.perAddressPerHour; i += 1) r = await call(handle, { body: PDF, address: "busy" });
    expect(r.source).toBe("prepared");
    expect(r.notice).toMatch(/from one place this hour, so your file was not read/);
  });

  it("GET is the example, with no notice", async () => {
    const r = await call(handler(), { method: "GET" });
    expect(r.source).toBe("prepared");
    expect(r.notice).toBeNull();
    expect(r.counts).toEqual({ lines: 10, priced: 8, aside: 2 });
  });

  it("the deployed GET export works with no key at all", async () => {
    const res = await GET(new Request("http://localhost/api/read"));
    expect(res.status).toBe(200);
    expect(((await res.json()) as ReadResult).source).toBe("prepared");
  });

  it("other methods are refused", async () => {
    const r = await call(handler(), { method: "PUT", body: PDF });
    expect(r.code).toBe(405);
  });

  it("answers are never cached", async () => {
    const r = await call(handler(), { method: "GET" });
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("content-type")).toMatch(/application\/json/);
  });
});

const root = path.resolve(import.meta.dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");
const sources = (dir: string) =>
  readdirSync(path.join(root, dir), { recursive: true })
    .map(String)
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))
    .map((f) => path.join(dir, f));

describe("nothing is kept", () => {
  // The page says nothing is stored. These files are everything a request touches;
  // none of them may write a file, open a database or log what was read.
  const touched = ["api/read.ts", ...sources("server"), ...sources("src/core")];
  const src = touched.map(read).join("\n");

  it("covers the files a request runs", () => {
    expect(touched).toEqual(expect.arrayContaining(["api/read.ts", "server/anthropic.ts", "server/budget.ts"]));
  });
  it("no file writes", () => {
    expect(src).not.toMatch(/writeFile|createWriteStream|appendFile|node:fs|from "fs"/);
  });
  it("no database or storage client", () => {
    expect(src).not.toMatch(/supabase|@vercel\/(blob|kv|postgres)|redis|mongodb|pg"/i);
  });
  it("no logging of what was read", () => {
    expect(src).not.toMatch(/console\.(log|info|warn|error|debug)/);
  });
  it("the core has no clock, no network and no environment", () => {
    const core = sources("src/core").map(read).join("\n");
    expect(core).not.toMatch(/Date\.now|new Date\(|fetch\(|process\.env|Math\.random/);
  });
});

describe("the words", () => {
  const page = [read("index.html"), ...sources("src/app").map(read), ...sources("src/ui").map(read)].join("\n");
  const api = ["api/read.ts", ...sources("server"), ...sources("src/core")].map(read).join("\n");
  const EM = String.fromCharCode(0x2014);

  it("no em dashes on the page", () => {
    expect(page.includes(EM)).toBe(false);
  });
  it("no em dashes in anything the API can say", () => {
    expect(api.includes(EM)).toBe(false);
  });
  it("no em dashes in the README", () => {
    expect(read("README.md").includes(EM)).toBe(false);
  });
  it("the page says nothing is kept", () => {
    expect(page).toMatch(/nothing is (kept|stored|saved)/i);
  });
  it("the page names the invented group", () => {
    expect(page).toMatch(/Harbour (&amp;|&) Co/);
  });
});
