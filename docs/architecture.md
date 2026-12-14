# Architecture

The invoice reader is a static React page and one Vercel function. The page draws; the
function reads; a pure core does every piece of arithmetic in between.

## The dependency rule

```
src/app  ──┐
           ├──> src/core   (pure: no I/O, no clock, no network, no env)
api/     ──┤
           └──> server/    (the model call, the budget guards, the schema for model output)
```

- `src/core` imports nothing but its own files. Every rule in it is tested with tables of
  inputs, with no key and no network.
- `server/` holds what only the function needs: `anthropic.ts` (the one model call, plain
  `fetch`), `budget.ts` (size, type, page, rate and kill-switch guards, with an injectable
  clock), `schema.ts` (zod schema the model's reply must pass before the core sees it).
- `api/read.ts` parses the request, runs the guards, calls the model through an injected
  `read`, passes the transcription through `normalize()` and `readInvoice()`, and shapes
  the response. It is built as `createHandler(deps)` so the tests can replace the model.
- `src/app` validates the response with zod (`src/app/api.ts`) and only formats it. The page
  does no arithmetic except the width of a comparison bar.

## One request

1. The page shrinks a photo to at most 2000 px (a JPEG), refuses anything over 4 MB before
   sending, and POSTs the raw bytes to `/api/read`.
2. The function reads the body as a stream and stops at 4 MB.
3. `checkFile` sniffs the first bytes (PDF, JPEG, PNG, WebP) and counts PDF pages.
4. `checkBudget` applies the kill switch, a per-instance daily count and a per-address
   hourly limit.
5. `readDocument` sends the document once to the Anthropic Messages API with a single tool,
   `record_invoice`, that asks for a transcription and nothing else. The reply is checked
   against `rawInvoiceSchema`.
6. `normalize()` turns printed strings into integer cents. `readInvoice()` prices each line
   (`pricing.ts` over `units.ts`), sets aside what it cannot price (`aside.ts`) and
   reconciles the lines with the printed subtotal (`reconcile.ts`).
7. Any failure on the way answers 200 with the prepared example and a notice in words. The
   prepared example is a stored transcription that runs through steps 6 and 7 like a live one.

Nothing is written anywhere. A test (`api/read.test.ts`, "nothing is kept") reads every file a
request runs and fails on file writes, storage clients or logging.

## Local development

`dev/vite-api.ts` is a small Vite plugin that serves `api/*.ts` in-process, for both
`vite` (dev) and `vite preview` (the built app the end-to-end test runs against). It turns the
Node request into a Web `Request`, calls the module's exported `GET`/`POST`, and streams the
Web `Response` back, which is the same contract Vercel uses. No `vercel dev`, no second port.

## Import specifiers

Code that runs inside the Vercel function (`api/`, `server/`, `src/core/`) imports with a
`.js` extension (`./units.js`), which TypeScript maps to `.ts` and which still resolves after
Vercel compiles each file to ESM on its own. Browser-only code (`src/app/`, `src/ui/`) is
bundled by Vite and imports without extensions.
