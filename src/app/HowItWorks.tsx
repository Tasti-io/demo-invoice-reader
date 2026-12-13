/**
 * "How it works": the pipeline as a numbered diagram, the one rule, the guards, and the
 * plain-words account of what is real on this page and what is not.
 */
import { Card } from "../ui/Card";
import { Dot } from "../ui/Chip";
import { delay, vars } from "../ui/motion";

const STEPS = [
  {
    title: "Transcribe",
    who: "model",
    text: "Claude reads the page and returns every amount as the text printed on it. Nothing else.",
    file: "server/anthropic.ts",
  },
  {
    title: "Normalize",
    who: "code",
    text: "Printed strings become integer cents. Credits in brackets become negative.",
    file: "src/core/normalize.ts",
  },
  {
    title: "Parse packs",
    who: "code",
    text: "5 x 2.5 KG, 36 x 454 G, 6/100 OZ, a bare KG: each becomes kilograms, litres or each.",
    file: "src/core/units.ts",
  },
  {
    title: "Price",
    who: "code",
    text: "The line total divided by how much the line bought. Per pound too, for weight.",
    file: "src/core/pricing.ts",
  },
  {
    title: "Reconcile",
    who: "code",
    text: "The lines are added up and compared with the invoice's own subtotal, to the cent.",
    file: "src/core/reconcile.ts",
  },
  {
    title: "Set aside",
    who: "code",
    text: "Anything that cannot be priced honestly is listed apart, with the reason in words.",
    file: "src/core/aside.ts",
  },
] as const;

const GUARDS = [
  [
    "A provider spend cap",
    "on the Anthropic workspace the key belongs to. The provider enforces it, so code cannot bypass it.",
  ],
  ["A kill switch", "DEMO_LIVE_READS=false serves the prepared example instead, and the page says so."],
  ["Small documents only", "4 MB, 6 pages, and the bytes must really be a PDF or an image, not a renamed file."],
  ["A rate limit", "4 reads an hour per address and a daily count per instance."],
  ["A fallback through the same code", "the prepared example runs the same normalize and pricing as a live read."],
] as const;

const SOURCE = "https://github.com/Tasti-io/demo-invoice-reader/blob/main/";

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-[1180px] scroll-mt-20 px-5 pt-28" aria-labelledby="how-title">
      <p className="kicker">How it works</p>
      <h2 id="how-title" className="display mt-4 max-w-[18ch] text-[clamp(32px,4.6vw,54px)]">
        One model call. Everything after it is arithmetic.
      </h2>
      <p className="lead mt-5 max-w-[62ch] text-[17px] leading-[1.6]">
        An invoice tells you what a case cost. It does not tell you what the thing inside cost, and that is the only
        number that compares. One supplier sells mozzarella as 5 x 2.5 kg, another as a 25 lb case, a third by the bag.
        Until each becomes a price per kilogram, nobody can say which is cheaper, and so in practice nobody does.
      </p>

      <ol className="pipeline mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-6" style={vars({ "--gap": "16px" })}>
        {STEPS.map((s, i) => (
          <li key={s.title} className="pipe-step card fade-up flex flex-col p-5" style={delay(i * 60)}>
            <span className="flex items-center justify-between">
              <span
                className={`num grid size-[38px] place-items-center rounded-full text-[14px] font-semibold ${
                  s.who === "model" ? "bg-fg text-bg" : "bg-accent-soft text-accent-text"
                }`}
              >
                {i + 1}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{s.who}</span>
            </span>
            <h3 className="mt-4 text-[19px] font-bold">{s.title}</h3>
            <p className="mt-1.5 text-[13.5px] leading-[1.55] text-muted">{s.text}</p>
            <a
              href={`${SOURCE}${s.file}`}
              className="num mt-auto pt-4 text-[11px] break-all text-accent-text hover:underline"
            >
              {s.file}
            </a>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card className="relative overflow-hidden p-7">
          <p className="kicker">The one rule</p>
          <p className="display mt-4 text-[clamp(28px,3.4vw,40px)]">
            The model transcribes. <span className="text-accent-text">It never calculates.</span>
          </p>
          <p className="mt-4 text-[14.5px] leading-[1.6] text-muted">
            A model asked to produce the final figure would simply be believed. Code that does the arithmetic can be
            checked, and the check is on the page: if a digit was misread, the lines stop adding up to the subtotal, and
            the summary says so before you trust a single price.
          </p>
        </Card>
        <Card className="p-7">
          <p className="kicker">Guards, strongest first</p>
          <ul className="mt-4 space-y-3">
            {GUARDS.map(([title, text]) => (
              <li key={title} className="flex gap-3 text-[14.5px] leading-[1.55]">
                <span className="mt-[7px]">
                  <Dot tone="accent" />
                </span>
                <span className="text-muted">
                  <b className="font-semibold text-fg">{title}</b> {text}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-16 grid gap-x-12 gap-y-10 md:grid-cols-2">
        <article>
          <h3 className="text-[22px] font-bold">What gets set aside</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            A line with no pack size printed has nothing to divide by, so it gets no price. Neither does a pack
            described as &ldquo;box&rdquo;, a credit, or a line that works out to a figure no food costs, which almost
            always means a misread digit. Each one is listed with the reason, below the prices, and none of them is
            folded into a number.
          </p>
        </article>
        <article>
          <h3 className="text-[22px] font-bold">What is real here, and what is not</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            When you upload a file, the reading is real and so is every number. When the demo is switched off, has used
            its budget for the day, or cannot read your file, it shows a sample invoice instead and says so at the top.
            The sample is a document we typed in for a fictional group called Harbour &amp; Co. It goes through exactly
            the same arithmetic, but it is not yours, and the page never pretends otherwise.
          </p>
        </article>
        <article>
          <h3 className="text-[22px] font-bold">What this is the first step of</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            One invoice gives you prices. Twelve weeks of them give you movement: the cheese that crept up while the
            pizza price stayed where it was, or the same chicken bought from two suppliers at two prices in the same
            month. That is what{" "}
            <a className="font-medium text-accent-text hover:underline" href="https://desk.tasti.io">
              Tasti Desk
            </a>{" "}
            does with every invoice a group receives, and it starts with exactly this read.
          </p>
        </article>
        <article>
          <h3 className="text-[22px] font-bold">Where to start</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            With one question: do you know what you paid per kilogram for your three biggest ingredients last month,
            from each supplier? If the answer involves a spreadsheet somebody updates when they remember, write to{" "}
            <a
              className="font-medium text-accent-text hover:underline"
              href="mailto:yuriy@tasti.io?subject=Invoice%20reader"
            >
              yuriy@tasti.io
            </a>
            . Built in Vancouver by Yuriy Romanyuk, who ran restaurant operations before building software for them.
          </p>
        </article>
      </div>
    </section>
  );
}
