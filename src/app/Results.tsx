/**
 * What came back, drawn. No arithmetic happens here beyond formatting and the width of
 * a comparison bar: every figure is the server's, computed in src/core, so what the
 * visitor sees is what the tests checked.
 */
import { useState } from "react";
import { ASIDE_LABEL } from "../core/aside.js";
import { formatCents, formatQuantity } from "../core/money.js";
import type { BaseUnit, Check, PricedRow, ReadResult, UnitPrice } from "../core/types.js";
import { Button } from "../ui/Button";
import { Card, Stat } from "../ui/Card";
import { Chip, Dot, type Tone } from "../ui/Chip";
import { Count, Money } from "../ui/Money";
import { delay, vars } from "../ui/motion";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Notice({ result }: { result: ReadResult }) {
  if (result.source === "live") return null;
  return (
    <div
      role="status"
      className="fade-up mt-5 flex gap-3 rounded-xl bg-surface-2 px-4 py-3 text-[14px] leading-[1.55] text-muted"
    >
      <span className="mt-[7px]">
        <Dot tone={result.notice ? "warn" : "accent"} />
      </span>
      <p>
        {result.notice ? (
          <>
            <b className="font-semibold text-fg">This is the sample invoice, not yours.</b> {cap(result.notice)}.
            Everything below is the same arithmetic on a document we typed in for a fictional group, Harbour &amp; Co.
          </>
        ) : (
          <>
            <b className="font-semibold text-fg">A sample invoice</b>, typed in for a fictional group, Harbour &amp; Co.
            It goes through exactly the same code as an upload.
          </>
        )}
      </p>
    </div>
  );
}

const checkTone = (c: Check): Tone =>
  c.status === "adds-up" ? "ok" : c.status === "does-not-add-up" ? "crit" : "neutral";

function Summary({ result }: { result: ReadResult }) {
  const c = result.check;
  const tone = checkTone(c);
  const status =
    c.status === "adds-up"
      ? "Reconciled to the cent"
      : c.status === "does-not-add-up"
        ? `Off by ${formatCents(Math.abs(c.differenceCents))}`
        : "Nothing printed to check";
  return (
    <div
      className="fade-up mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line shadow-[0_0_0_1px_var(--line)] lg:grid-cols-4"
      style={delay(60)}
    >
      <Stat
        className="bg-surface p-4 sm:p-5"
        label="Lines priced"
        value={
          <>
            <Count value={result.counts.priced} />
            <span className="text-muted"> of {result.counts.lines}</span>
          </>
        }
        note="per kg, L or each"
      />
      <Stat
        className="bg-surface p-4 sm:p-5"
        label="Set aside"
        value={<Count value={result.counts.aside} />}
        note="each with the reason"
      />
      <Stat
        className="bg-surface p-4 sm:p-5"
        label={c.status === "nothing-to-check" ? "Invoice prints" : `Invoice ${c.basis}`}
        value={
          c.status === "nothing-to-check" ? (
            <span className="text-muted">none</span>
          ) : (
            <Money cents={c.statedCents} count />
          )
        }
        note={c.status === "nothing-to-check" ? "no subtotal or total" : "as printed"}
      />
      <Stat
        className="bg-surface p-4 sm:p-5"
        label="Lines add up to"
        value={<Money cents={c.linesCents} count />}
        note={
          <span className="inline-flex items-center gap-1.5" data-testid="reconcile-status">
            <Dot tone={tone} pulse={tone === "crit"} />
            <span className={tone === "ok" ? "text-ok" : tone === "crit" ? "text-crit" : ""}>{status}</span>
          </span>
        }
      />
    </div>
  );
}

function CheckNote({ check: c }: { check: Check }) {
  const text =
    c.status === "adds-up"
      ? `The ${c.basis} printed on the invoice is ${formatCents(c.statedCents)}, and the lines read add up to exactly that, so the dollar amounts came through intact. This check does not cover pack sizes, so glance at those against the paper.`
      : c.status === "does-not-add-up"
        ? `The lines add up to ${formatCents(c.linesCents)}, but the invoice prints a ${c.basis} of ${formatCents(c.statedCents)}, a difference of ${formatCents(Math.abs(c.differenceCents))}. Either a line was misread or the invoice's own arithmetic is off. Check against the paper before trusting the prices below.`
        : "The invoice prints no subtotal or total, so there was nothing to check the lines against.";
  return (
    <p
      className={`fade-up mt-4 max-w-[80ch] text-[14px] leading-[1.6] ${c.status === "does-not-add-up" ? "text-crit" : "text-muted"}`}
      style={delay(100)}
    >
      {text}
    </p>
  );
}

type Weight = "kg" | "lb";

function shown(u: UnitPrice, weight: Weight) {
  const lb = weight === "lb" && u.perLbCents != null;
  return {
    cents: lb ? (u.perLbCents ?? u.cents) : u.cents,
    label: lb ? "lb" : u.label,
    amount: lb ? (u.quantityLb ?? u.quantity) : u.quantity,
  };
}

function PricedTable({ rows, weight }: { rows: PricedRow[]; weight: Weight }) {
  // The bar compares like with like: each line against the dearest line in the same unit.
  const max: Partial<Record<BaseUnit, number>> = {};
  for (const r of rows) max[r.unit.base] = Math.max(max[r.unit.base] ?? 0, r.unit.cents);

  return (
    <table className="stack-sm w-full border-collapse text-[14px]" data-testid="priced">
      <caption className="sr-only">Priced lines, with the price per kilogram, litre or each</caption>
      <thead>
        <tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">
          <th scope="col" className="py-3 pr-3 pl-5 font-semibold">
            Item
          </th>
          <th scope="col" className="px-3 py-3 font-semibold">
            Pack, as printed
          </th>
          <th scope="col" className="px-3 py-3 text-right font-semibold">
            Qty
          </th>
          <th scope="col" className="px-3 py-3 text-right font-semibold">
            Line total
          </th>
          <th scope="col" className="py-3 pr-5 pl-3 text-right font-semibold">
            Per unit
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const s = shown(r.unit, weight);
          const ratio = (max[r.unit.base] ?? 0) > 0 ? r.unit.cents / (max[r.unit.base] ?? 1) : 0;
          return (
            <tr key={r.n} className="fade-up border-t border-line align-top" style={delay(140 + i * 35)}>
              <td className="py-3.5 pr-3 pl-5">
                <span className="block font-medium">{r.description}</span>
                {r.code ? <span className="num text-[12px] text-muted">#{r.code}</span> : null}
              </td>
              <td className="px-3 py-3.5" data-label="Pack">
                <span className="flex flex-col items-end gap-0.5 md:items-start">
                  <span className="num rounded-md bg-surface-2 px-1.5 py-0.5 text-[12.5px]">{r.pack}</span>
                  <span className="text-[12px] text-muted">
                    <span className="num">{formatQuantity(Math.round(s.amount * 1000) / 1000)}</span> {s.label} on this
                    line
                  </span>
                </span>
              </td>
              <td className="num px-3 py-3.5 text-right" data-label="Qty">
                {formatQuantity(r.cases)}
              </td>
              <td className="num px-3 py-3.5 text-right" data-label="Line total">
                {formatCents(r.lineTotalCents)}
              </td>
              <td className="py-3.5 pr-5 pl-3 text-right" data-label="Per unit">
                <span className="inline-flex min-w-[112px] flex-col items-end gap-1.5">
                  <span className="num text-[15px] font-semibold whitespace-nowrap">
                    {formatCents(s.cents)}
                    <span className="text-muted">/{s.label}</span>
                  </span>
                  <span className="unit-bar w-full max-w-[112px]" aria-hidden="true">
                    <span style={vars({ "--w": ratio.toFixed(3), "--d": `${200 + i * 35}ms` })} />
                  </span>
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function AsideList({ result }: { result: ReadResult }) {
  return (
    <Card className="fade-up mt-6 overflow-hidden" style={delay(220)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-4">
        <h3 className="text-[19px] font-bold">
          Set aside, <span className="num">{result.aside.length}</span>
        </h3>
        <span className="text-[13.5px] text-muted">lines read but not priced, and why</span>
      </div>
      {result.aside.length ? (
        <ul data-testid="aside">
          {result.aside.map((a) => (
            <li
              key={a.n}
              className="flex flex-col gap-2 border-t border-line px-5 py-3.5 first:border-t-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
            >
              <span className="min-w-0">
                <span className="block font-medium">{a.description}</span>
                <span className="text-[12.5px] text-muted">
                  {a.pack ? <span className="num">{a.pack}</span> : "no pack printed"}
                  {a.lineTotalCents != null ? (
                    <>
                      {" "}
                      &middot; <span className="num">{formatCents(a.lineTotalCents)}</span>
                    </>
                  ) : null}
                </span>
              </span>
              <span className="flex flex-col items-start gap-1.5 sm:max-w-[52%] sm:items-end sm:text-right">
                <Chip tone="warn">
                  <Dot tone="warn" /> {ASIDE_LABEL[a.kind]}
                </Chip>
                <span className="text-[13.5px] text-muted">{cap(a.reason)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 py-4 text-[14px] text-muted">Nothing. Every line printed enough to be priced.</p>
      )}
    </Card>
  );
}

function WeightToggle({ weight, onChange }: { weight: Weight; onChange: (w: Weight) => void }) {
  return (
    <fieldset className="inline-flex rounded-xl bg-surface-2 p-1 shadow-[inset_0_0_0_1px_var(--line)]">
      <legend className="sr-only">Weight unit</legend>
      {(["kg", "lb"] as const).map((w) => (
        <button
          key={w}
          type="button"
          aria-pressed={weight === w}
          onClick={() => onChange(w)}
          className={`h-8 rounded-lg px-3 text-[13px] font-semibold transition ${
            weight === w
              ? "bg-surface text-fg shadow-[0_1px_2px_rgba(0,0,0,.08),0_0_0_1px_var(--line)]"
              : "text-muted hover:text-fg"
          }`}
        >
          per {w}
        </button>
      ))}
    </fieldset>
  );
}

export function Results({
  result,
  onAnother,
  onSample,
}: {
  result: ReadResult;
  onAnother: () => void;
  onSample: () => void;
}) {
  const [weight, setWeight] = useState<Weight>("kg");
  const prepared = result.source === "prepared";
  const anyWeight = result.priced.some((p) => p.unit.perLbCents != null);
  const meta = [
    result.supplier ?? "Supplier not printed",
    result.invoiceNumber ? `Invoice ${result.invoiceNumber}` : null,
    result.date,
    result.currency,
  ].filter(Boolean);

  return (
    <div data-testid="results" data-source={result.source}>
      <div className="fade-up flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[clamp(24px,3vw,32px)] font-bold">{prepared ? "The sample invoice" : "Your invoice"}</h2>
          <p className="mt-1 text-[14px] text-muted">{meta.join(" · ")}</p>
        </div>
        <Chip tone={prepared ? "neutral" : "accent"}>
          <Dot tone={prepared ? "neutral" : "accent"} />
          {prepared ? "Prepared example" : "Read just now, not kept"}
        </Chip>
      </div>

      <Notice result={result} />
      <Summary result={result} />
      <CheckNote check={result.check} />

      <Card className="fade-up mt-6 overflow-hidden" style={delay(160)}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h3 className="text-[19px] font-bold">
            Priced, <span className="num">{result.priced.length}</span>
          </h3>
          {anyWeight ? <WeightToggle weight={weight} onChange={setWeight} /> : null}
        </div>
        {result.priced.length ? (
          <PricedTable rows={result.priced} weight={weight} />
        ) : (
          <p className="px-5 py-4 text-[14px] text-muted">
            No line on this invoice printed enough to work out a unit price. They are all listed below with the reason.
          </p>
        )}
      </Card>

      <AsideList result={result} />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={onAnother}>
          Read another invoice
        </Button>
        {prepared ? null : (
          <>
            <Button variant="default" onClick={onSample}>
              Try the sample invoice
            </Button>
            <span className="text-[13.5px] text-muted">
              Your file has already been dropped. Reloading the page clears this table too.
            </span>
          </>
        )}
      </div>
    </div>
  );
}
