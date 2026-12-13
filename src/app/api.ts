/**
 * The page's side of /api/read. The answer is checked against a schema before the
 * page draws anything from it: the page does no arithmetic, so the only way a wrong
 * number reaches the screen is a wrong answer, and a wrong shape stops here.
 */
import { z } from "zod";
import type { ReadResult } from "../core/types.js";

const cents = z.number().nullable();
const row = {
  n: z.number().int(),
  code: z.string().nullable(),
  description: z.string(),
  pack: z.string().nullable(),
  // NaN goes over the wire as null; the page shows nothing for it.
  cases: z
    .number()
    .nullable()
    .transform((v) => v ?? Number.NaN),
  lineTotalCents: cents,
};

export const readResultSchema = z.object({
  supplier: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  date: z.string().nullable(),
  currency: z.string(),
  totalCents: cents,
  priced: z.array(
    z.object({
      ...row,
      unit: z.object({
        base: z.enum(["kg", "l", "ea"]),
        label: z.string(),
        cents: z.number(),
        perLbCents: cents,
        quantity: z.number(),
        quantityLb: cents,
      }),
    }),
  ),
  aside: z.array(
    z.object({
      ...row,
      kind: z.enum(["no-amount", "credit", "zero", "no-pack", "no-quantity", "unreadable-pack", "implausible"]),
      reason: z.string(),
    }),
  ),
  check: z.discriminatedUnion("status", [
    z.object({ status: z.literal("nothing-to-check"), linesCents: z.number() }),
    z.object({
      status: z.enum(["adds-up", "does-not-add-up"]),
      linesCents: z.number(),
      statedCents: z.number(),
      basis: z.enum(["subtotal", "total"]),
      differenceCents: z.number(),
    }),
  ]),
  counts: z.object({ lines: z.number(), priced: z.number(), aside: z.number() }),
  source: z.enum(["live", "prepared"]),
  notice: z.string().nullable(),
}) satisfies z.ZodType<ReadResult, unknown>;

export const MAX_BYTES = 4 * 1024 * 1024;

async function parse(res: Response): Promise<ReadResult> {
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (body as { error?: unknown } | null)?.error;
    throw new Error(typeof error === "string" ? error : `request failed (${res.status})`);
  }
  const parsed = readResultSchema.safeParse(body);
  if (!parsed.success) throw new Error("the reader answered in a shape this page does not know");
  return parsed.data;
}

/** The prepared example. Costs nothing and needs no key. */
export async function fetchSample(signal?: AbortSignal): Promise<ReadResult> {
  return parse(await fetch("/api/read", { signal: signal ?? null }));
}

/** One invoice, sent as the raw body. */
export async function readFile(body: Blob, signal?: AbortSignal): Promise<ReadResult> {
  return parse(
    await fetch("/api/read", {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body,
      signal: signal ?? null,
    }),
  );
}
