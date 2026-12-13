/**
 * /api/read
 *
 *   GET   the prepared example. No model, costs nothing.
 *   POST  one invoice as the raw request body (a PDF or an image), read live.
 *
 * Nothing is stored. The bytes live in this function's memory for the length of one
 * request, go to the model once to be transcribed, and are dropped when the response
 * is sent. There is no database, no file write and no logging of the document or of
 * what was read from it. A test reads this file and its imports for any of those, so
 * the claim on the page cannot quietly go stale.
 *
 * Every failure (off, over budget, wrong file, model unreachable, not an invoice)
 * still answers 200 with the prepared example and a notice saying why. A visitor who
 * arrives after somebody else spent the budget gets a working page that is honest
 * about what it is showing, not an error.
 */

import { readDocument } from "../server/anthropic.js";
import { type CheckBudget, callerAddress, checkFile, createBudget, type Env, LIMITS } from "../server/budget.js";
import { normalize } from "../src/core/normalize.js";
import { readInvoice } from "../src/core/read-invoice.js";
import { SAMPLE_RAW } from "../src/core/sample.js";
import type { ReadResult } from "../src/core/types.js";

export interface Deps {
  env: () => Env;
  checkBudget: CheckBudget;
  read: typeof readDocument;
}

const MB = 1024 * 1024;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

const sample = (notice: string | null = null): ReadResult => ({
  ...readInvoice(normalize(SAMPLE_RAW)),
  source: "prepared",
  notice,
});

/** The raw body, capped while it streams so an oversized upload is never held whole. */
async function rawBody(request: Request): Promise<Uint8Array | { tooBig: true }> {
  const declared = Number(request.headers.get("content-length"));
  if (declared > LIMITS.maxBytes) return { tooBig: true };
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > LIMITS.maxBytes) {
      await reader.cancel();
      return { tooBig: true };
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method === "GET" || request.method === "HEAD") return json(sample());
    if (request.method !== "POST") return json({ error: "GET or POST only" }, 405);

    const body = await rawBody(request);
    if ("tooBig" in body) {
      return json(sample(`that file is over ${LIMITS.maxBytes / MB} MB, so it was not read`));
    }

    const file = checkFile(body);
    if (file.refused !== undefined) return json(sample(`${file.refused}, so it was not read`));

    const blocked = deps.checkBudget(callerAddress(request.headers));
    if (blocked) return json(sample(`${blocked}, so your file was not read`));

    try {
      const { raw } = await deps.read({ bytes: body, mediaType: file.mediaType, apiKey: deps.env().ANTHROPIC_API_KEY });
      const invoice = normalize(raw);
      if (!invoice.isInvoice) return json(sample("the model read your file and found no invoice lines in it"));
      const live: ReadResult = { ...readInvoice(invoice), source: "live", notice: null };
      return json(live);
    } catch (err) {
      const why =
        err instanceof Error && err.name === "TimeoutError"
          ? "the read took too long"
          : "the reader could not finish just now";
      return json(sample(`${why}, so your file was not read`));
    }
  };
}

const env = () => process.env;
const handle = createHandler({ env, checkBudget: createBudget({ env }), read: readDocument });

export function GET(request: Request): Promise<Response> {
  return handle(request);
}

export function POST(request: Request): Promise<Response> {
  return handle(request);
}
