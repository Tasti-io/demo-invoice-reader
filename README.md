# Invoice reader

One supplier invoice in, a price per kilogram, litre or each beside every line out. The model transcribes; code does the arithmetic.

[![Live demo](https://img.shields.io/badge/live-invoices.tasti.io-0abab5)](https://invoices.tasti.io)
[![CI](https://github.com/Tasti-io/demo-invoice-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/Tasti-io/demo-invoice-reader/actions/workflows/ci.yml)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6)](tsconfig.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-121615)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.png">
  <img alt="The invoice reader showing the sample invoice: eight lines priced per kilogram, litre or each, two set aside, and the lines reconciled to the printed subtotal" src="docs/media/hero-light.png">
</picture>

## Try it

Open **[invoices.tasti.io](https://invoices.tasti.io)** and press **Try the sample invoice**. Then drop in a real one, a PDF or a phone photo of the page. On a phone, **Take a photo** opens the camera.

Links straight to the sample: [invoices.tasti.io/#sample](https://invoices.tasti.io/#sample).

## What it proves

**The job.** An invoice says what a case cost. It does not say what the thing inside cost, and that is the only number that compares across suppliers and months. One supplier sells mozzarella as `5 x 2.5 KG`, the next as a `25 LB` case, a third by the bag. Turning each line into a price per kilogram by hand means a calculator and a unit conversion per line, so in most kitchens it simply does not happen.

**The number it surfaces.** A price per kilogram, litre or each beside every line it can price honestly, the working behind it (`50 kg on this line`), and one check you can trust at a glance: do the lines add up to the subtotal printed on the invoice, to the cent.

**What it will not do.** Guess. A line with no pack size, a pack it cannot read, a credit, a missing amount, or a result no food costs goes to a separate list with the reason in words.

| Light                                           | Dark                                          | Phone                                                    |
| ----------------------------------------------- | --------------------------------------------- | -------------------------------------------------------- |
| ![Results, light](docs/media/results-light.png) | ![Results, dark](docs/media/results-dark.png) | ![Results at 375 px, light](docs/media/mobile-light.png) |

<details>
<summary>The reading state and the "How it works" section</summary>

![Pages fly in as a stack while a scan line reads the top sheet](docs/media/reading-light.png)

![How it works: a numbered pipeline, the one rule, the guards](docs/media/how-it-works-light.png)

</details>

## Architecture

```mermaid
flowchart LR
  page["Page<br/>src/app"] -- "POST raw bytes" --> fn["api/read.ts"]
  fn --> body{"Stream body<br/>4 MB cap"}
  body --> file{"checkFile<br/>magic bytes, pages"}
  file --> budget{"checkBudget<br/>kill switch, rate limit"}
  budget --> model["server/anthropic.ts<br/>transcribe only"]
  model --> zod{"zod<br/>rawInvoiceSchema"}
  zod --> core["src/core<br/>normalize, units, pricing,<br/>reconcile, aside"]
  core --> res["JSON response<br/>source: live"]
  body -. refused .-> sample["Prepared example<br/>same core"]
  file -. refused .-> sample
  budget -. refused .-> sample
  model -. failed .-> sample
  zod -. not an invoice .-> sample
  sample --> res2["JSON response<br/>source: prepared + notice"]
  res --> page
  res2 --> page
```

```mermaid
sequenceDiagram
  autonumber
  actor V as Visitor
  participant P as Page (React)
  participant F as /api/read
  participant G as Guards (server/budget.ts)
  participant M as Anthropic API
  participant C as Core (src/core)
  V->>P: Drop invoice.pdf
  P->>P: Shrink photos, refuse over 4 MB
  P->>F: POST bytes
  F->>G: checkFile, checkBudget
  G-->>F: ok
  F->>M: One document, one tool: record_invoice
  M-->>F: Amounts as printed strings
  F->>F: zod check of the reply
  F->>C: normalize() then readInvoice()
  C-->>F: priced, aside, check (integer cents)
  F-->>P: 200 JSON, nothing stored
  P->>P: zod check, then draw
  P-->>V: Prices per kg / L / each, set-aside list, reconciled dot
```

More in [docs/architecture.md](docs/architecture.md).

## The one rule

**The model transcribes. It never calculates.**

Claude is asked for every amount as the string printed on the page, through a single tool whose description says "Transcribe only". From there it is ordinary, tested code: `normalize()` makes integer cents, `units.ts` parses packs, `pricing.ts` divides, `reconcile.ts` adds the lines up and compares them with the printed subtotal. A misread digit therefore shows up as an invoice that does not add up, on the page, instead of as a confident wrong price.

## Guards

Strongest first. Every refusal still answers with a working page: the prepared example, with the reason in words.

1. **Provider spend cap** on the Anthropic workspace the key belongs to. Enforced by the provider, so code cannot bypass it.
2. **Kill switch.** `DEMO_LIVE_READS=false` serves the prepared example to every upload.
3. **Small documents only.** 4 MB (checked while the body streams), 6 PDF pages, and the first bytes must really be a PDF, JPEG, PNG or WebP.
4. **Rate limit.** 4 reads per address per hour and 120 per instance per day. Per instance, which is why guard 1 exists.
5. **Same-code fallback.** The prepared example is a stored transcription that runs through the same `normalize()` and pricing as a live read.

Nothing is kept: no database, no file write, no log of the document or what was read from it. A test reads every file a request runs and fails if that changes.

## Decisions

<details>
<summary><b>A tool call for transcription, over asking the model for prices</b></summary>

We chose to ask the model only for strings as printed, over asking it for a price per kilogram, because a model's arithmetic cannot be checked after the fact and code's can. The reconciliation against the printed subtotal only means something if the model never touched the sums.
</details>

<details>
<summary><b>Reconcile against the goods subtotal, over the invoice total</b></summary>

We chose the subtotal, falling back to the total only when no subtotal is printed, because the total carries freight, fuel surcharges, deposits and tax, which are deliberately not product lines. Reconciling against it would fail on almost every real invoice and teach everyone to ignore the warning. The tolerance is one cent.
</details>

<details>
<summary><b>Set a line aside, over pricing it on an assumption</b></summary>

We chose to refuse "CS", "banana box" and other packs with no stated quantity, over treating them as one each, because an unreadable pack quietly read as "1 each" turns a $90 case into a $90 unit price. A false refusal costs one line in a visible list; a false price costs trust in every other number.
</details>

<details>
<summary><b>A wide plausibility range, over none</b></summary>

We chose to set aside anything under $0.20 or over $400 per kilogram (or $200 per litre), over publishing whatever the division gives, because a figure outside that range almost always means a misread pack ("5 x 2.5" read as "52.5"). Each lines have no range: an each can be a lemon or a stockpot.
</details>

<details>
<summary><b>The sample through the real code, over a screenshot of success</b></summary>

We chose to store the sample as the model would have returned it and run it through the same function, over a canned result, so the fallback exercises the real path and the end-to-end test can prove the whole pipeline without a key.
</details>

<details>
<summary><b>Plain fetch, over the Anthropic SDK</b></summary>

We chose one `fetch` with a 50 second abort signal, over the SDK, because the demo makes exactly one kind of request, and one less dependency is one less thing to audit in a public repository.
</details>

<details>
<summary><b>Vite and Vercel Functions, over Next.js</b></summary>

We chose a static Vite build plus `api/*.ts` functions with Web `Request`/`Response`, over a framework, because the page needs no server rendering and the function is a single handler. `dev/vite-api.ts` serves the same handlers in-process during `npm run dev` and `vite preview`, so there is no `vercel dev` step.
</details>

<details>
<summary><b>Integer cents with fractional unit prices, rounded only on display</b></summary>

We chose to keep line totals in integer cents and let a price per kilogram carry fractions of a cent until it is drawn, over rounding at each step, because comparisons between suppliers are often a few cents a kilogram and early rounding moves them.
</details>

## Run it locally

Node 22 or newer.

```bash
npm ci
npm run dev        # http://localhost:3030, page and /api/read together
```

Without a key every upload gets the prepared example, which is what it is for. For live reads, copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`. On Vercel the same two variables are project settings:

| Variable            | Meaning                                                          |
| ------------------- | ---------------------------------------------------------------- |
| `ANTHROPIC_API_KEY` | Key for the transcription call. Absent means live reads are off. |
| `DEMO_LIVE_READS`   | `false` is the kill switch.                                      |

## Tests

```bash
npm run typecheck  # tsc, strict + noUncheckedIndexedAccess
npm run lint       # Biome
npm test           # Vitest: 141 tests, no network, no key
npm run e2e        # builds, then Playwright: 7 smoke tests x desktop 1440 px and phone 375 px
npm run media      # re-captures docs/media and public/og.png from the running app
```

What is covered:

- **Core** (`src/core/*.test.ts`): pack parsing in every shape the sample and real invoices use, unit conversion, cents parsing and formatting, every set-aside reason, the plausibility edges, reconciliation (subtotal, total, nothing printed, one cent tolerance), the full arithmetic on the prepared example, and a generated table of 350 lines asserting each lands in exactly one list.
- **Server** (`server/*.test.ts`): magic-byte sniffing, page counting, size refusal, rate limits with a controlled clock, the kill switch, key cleaning, tool-call and prose recovery, the request shape sent to the model.
- **Endpoint** (`api/read.test.ts`): every failure path answers 200 with the sample and a notice that never leaks internals; a good read comes back live; nothing is kept (no file writes, storage clients or logging in any file a request runs); no em dashes in anything the page or API says.
- **End to end** (`e2e/smoke.spec.ts`): against the built app with live reads off, the sample renders with the right prices, per lb converts weight lines only, a renamed file and a real PDF both come back as the sample with the right notice, the theme toggle persists, nothing overflows at 375 px.

## Project layout

```
src/
  core/        pure domain: money, units, normalize, pricing, reconcile, aside, sample (+ tests)
  ui/          tokens.css (vendored, do not edit), fonts, Button, Card, Chip/Dot, Money, Logo, Frame
  app/         the screens: Reader, Sheets (reading state), Results, HowItWorks, api client
api/read.ts    Vercel function: guards, model call, core, response (+ tests)
server/        anthropic.ts (the one model call), budget.ts (guards), schema.ts (zod)
dev/           vite-api.ts: serves api/*.ts in-process for dev and preview
e2e/           Playwright smoke test and media capture
docs/          architecture.md, media/
```

---

Part of the [Tasti.io demos](https://demo.tasti.io). The data is the fictional Harbour & Co from [harbour-data](https://github.com/Tasti-io/harbour-data); the product these demos come from is [Tasti Desk](https://desk.tasti.io). Harbour & Co is invented. The machinery is not.
