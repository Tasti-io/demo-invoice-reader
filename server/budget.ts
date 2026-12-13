/**
 * What an anonymous stranger is allowed to spend.
 *
 * Reading a document costs far more than drafting a sentence, so the guards are
 * tight. Strongest first:
 *
 * 1. A spend limit on the Anthropic workspace the key belongs to. The only real
 *    ceiling, because the provider enforces it and code here cannot bypass it.
 * 2. A kill switch. DEMO_LIVE_READS=false and every upload gets the prepared example
 *    instead, with the swap stated on the page.
 * 3. Small documents only: a size cap, a page cap, and a check that the bytes are
 *    actually a PDF or an image and not something renamed.
 * 4. A per-address rate limit, and a per-instance daily count.
 *
 * Guard 4 is per running instance: serverless functions share no memory, so a busy
 * moment spreads across several. It stops one person leaning on the button; it is not
 * a global ceiling. That is why guard 1 exists.
 */

export const LIMITS = {
  // Vercel refuses request bodies over 4.5 MB, so the cap sits under it. The page
  // shrinks phone photos before sending, so a photo rarely gets near this.
  maxBytes: 4 * 1024 * 1024,
  maxPdfPages: 6,
  perAddressPerHour: 4,
  perInstancePerDay: 120,
} as const;

export const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export type MediaType = (typeof TYPES)[number];

const HOUR = 3_600_000;
const DAY = 86_400_000;
const MB = 1024 * 1024;

export type Env = Readonly<Record<string, string | undefined>>;

export function liveReadsEnabled(env: Env): boolean {
  return env.DEMO_LIVE_READS !== "false" && Boolean(env.ANTHROPIC_API_KEY);
}

const latin1 = new TextDecoder("latin1");
const ascii = (b: Uint8Array, from: number, to: number) => latin1.decode(b.subarray(from, to));

/** What the bytes actually are, from their first few, regardless of what the name claims. */
export function sniff(b: Uint8Array): MediaType | null {
  if (b.length >= 5 && ascii(b, 0, 5) === "%PDF-") return "application/pdf";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && ascii(b, 1, 4) === "PNG") return "image/png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return "image/webp";
  return null;
}

/**
 * A rough page count without a PDF library: count page objects. Compressed object
 * streams can hide them, in which case this returns 0 and the size cap is what holds.
 * Rough is fine; it is a cost guard, not a parser.
 */
export function pdfPages(bytes: Uint8Array): number {
  return (latin1.decode(bytes).match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
}

export type FileCheck = { mediaType: MediaType; refused?: undefined } | { refused: string };

/** Check the file itself. Returns the real media type, or the reason it was refused. */
export function checkFile(bytes: Uint8Array | null | undefined): FileCheck {
  if (!bytes?.length) return { refused: "no file arrived" };
  if (bytes.length > LIMITS.maxBytes) {
    return {
      refused: `that file is ${(bytes.length / MB).toFixed(1)} MB; the demo reads up to ${LIMITS.maxBytes / MB} MB`,
    };
  }
  const mediaType = sniff(bytes);
  if (!mediaType) return { refused: "that does not look like a PDF or a photo" };
  if (mediaType === "application/pdf") {
    const pages = pdfPages(bytes);
    if (pages > LIMITS.maxPdfPages) {
      return { refused: `that PDF has ${pages} pages; the demo reads up to ${LIMITS.maxPdfPages}` };
    }
  }
  return { mediaType };
}

/**
 * The rate limits, as an object with its own memory and clock. One instance per
 * running function in production; a fresh one per test, with a clock the test owns.
 */
export function createBudget({ now = () => Date.now(), env }: { now?: () => number; env: () => Env }) {
  const seen = new Map<string, { count: number; resetAt: number }>();
  let dayCount = 0;
  let dayStartedAt = now();

  /** Why this caller cannot have a live read right now, or null when they can. */
  return function checkBudget(address: string): string | null {
    if (!liveReadsEnabled(env())) return "live reading is off right now";

    const t = now();
    if (t - dayStartedAt > DAY) {
      dayCount = 0;
      dayStartedAt = t;
    }
    if (dayCount >= LIMITS.perInstancePerDay) return "the demo has read its share of invoices for today";

    const key = address || "unknown";
    const entry = seen.get(key);
    if (!entry || t > entry.resetAt) {
      seen.set(key, { count: 1, resetAt: t + HOUR });
    } else if (entry.count >= LIMITS.perAddressPerHour) {
      return `that is ${LIMITS.perAddressPerHour} invoices from one place this hour`;
    } else {
      entry.count += 1;
    }

    if (seen.size > 5000) for (const [k, v] of seen) if (t > v.resetAt) seen.delete(k);

    dayCount += 1;
    return null;
  };
}

export type CheckBudget = ReturnType<typeof createBudget>;

/** The caller's address, from the first hop Vercel's edge recorded. */
export function callerAddress(headers: Headers): string {
  return (headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
}
