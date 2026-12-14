/**
 * The tool: pick a file (or the sample), send it, show what came back.
 *
 *   idle  ->  reading  ->  done
 *                     \->  refused   (the page could not send it, or could not reach the reader)
 *
 * The server never fails a visitor: a refused file, an off switch or a model outage all
 * come back as the sample with a notice saying why. "refused" is only for what the page
 * itself catches before sending, or a network the page cannot cross.
 */
import { type DragEvent, useCallback, useEffect, useRef, useState } from "react";
import type { ReadResult } from "../core/types.js";
import { Button } from "../ui/Button";
import { CameraIcon, ShieldIcon, SparkIcon, UploadIcon } from "../ui/icons";
import { delay } from "../ui/motion";
import { Skeleton } from "../ui/Skeleton";
import { fetchSample, MAX_BYTES, readFile } from "./api";
import { Results } from "./Results";
import { Sheets } from "./Sheets";
import { shrink } from "./shrink";

type State =
  | { name: "idle" }
  | { name: "reading"; label: string; thumb: string | null; startedAt: number }
  | { name: "done"; result: ReadResult }
  | { name: "refused"; message: string };

const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/*";

/** The sample answers in milliseconds; a short floor lets the sheets land before the table. */
const SAMPLE_FLOOR_MS = 900;

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  return <span className="num">{Math.max(0, Math.round((now - since) / 1000))} s</span>;
}

function Reading({ state }: { state: Extract<State, { name: "reading" }> }) {
  return (
    <div className="grid items-center gap-8 md:grid-cols-[auto_1fr]" aria-busy="true">
      <div className="flex justify-center md:px-6">
        <Sheets thumb={state.thumb} reading label="Pages being read" />
      </div>
      <div className="min-w-0">
        <p className="shimmer text-[20px] font-semibold tracking-[-0.01em]" role="status">
          {state.label}
        </p>
        <p className="mt-1 text-[14px] text-muted">
          Usually about thirty seconds. <Elapsed since={state.startedAt} />
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl bg-surface-2 p-3">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="mt-3 h-5 w-20" />
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-2.5" aria-hidden="true">
          {[92, 80, 86, 70].map((w) => (
            <div key={w} className="flex items-center gap-3">
              <Skeleton className="h-3 w-28 shrink-0" />
              <span className="flex-1">
                <Skeleton className="h-3" />
              </span>
              <Skeleton className="h-3 w-14" />
              <span style={{ width: `${w}px` }}>
                <Skeleton className="h-3" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Idle({
  onFile,
  onSample,
  pick,
  camera,
}: {
  onFile: (f: File) => void;
  onSample: () => void;
  pick: () => void;
  camera: () => void;
}) {
  const [over, setOver] = useState(false);
  const stop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a drop target for the mouse; keyboard and touch use the buttons inside it */}
      <div
        className="dropzone flex flex-col items-center justify-center px-6 py-10 text-center sm:py-14"
        data-over={over}
        data-testid="dropzone"
        onDragEnter={(e) => {
          stop(e);
          setOver(true);
        }}
        onDragOver={(e) => {
          stop(e);
          setOver(true);
        }}
        onDragLeave={(e) => {
          stop(e);
          setOver(false);
        }}
        onDrop={(e) => {
          stop(e);
          setOver(false);
          const f = e.dataTransfer?.files?.[0];
          if (f) onFile(f);
        }}
      >
        <span className="drop-icon grid size-14 place-items-center rounded-2xl bg-surface text-accent-text shadow-[var(--shadow-card)]">
          <UploadIcon size={26} />
        </span>
        <p className="mt-5 font-display text-[26px] font-bold tracking-[-0.03em]">Drop an invoice here</p>
        <p className="mt-1.5 max-w-[40ch] text-[14.5px] text-muted">
          A PDF, or a photo of the page. On a phone you can take the photo right here.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button variant="primary" size="lg" onClick={pick}>
            <UploadIcon size={17} /> Choose a file
          </Button>
          <Button variant="default" size="lg" onClick={camera} className="sm:hidden">
            <CameraIcon size={17} /> Take a photo
          </Button>
          <Button variant="accent" size="lg" onClick={onSample}>
            <SparkIcon size={17} /> Try the sample invoice
          </Button>
        </div>
        <p className="num mt-6 text-[11.5px] uppercase tracking-[0.08em] text-muted">
          PDF, JPG, PNG, WebP &middot; up to 4 MB &middot; up to 6 pages
        </p>
      </div>

      <aside className="rounded-2xl bg-surface-2 p-6 text-[14px] leading-[1.6] text-muted" aria-labelledby="kept-title">
        <div className="flex items-center gap-2 text-accent-text">
          <ShieldIcon size={18} />
          <h2 id="kept-title" className="font-sans text-[12px] font-semibold uppercase tracking-[0.12em]">
            Nothing is kept
          </h2>
        </div>
        <p className="mt-3">
          Your file is held in memory for one request, sent once to Anthropic&rsquo;s API to be transcribed, and dropped
          when the answer comes back. <b className="font-semibold text-fg">No copy is written anywhere</b>: no database,
          no storage, no log of what was on the page.
        </p>
        <p className="mt-3">
          Under Anthropic&rsquo;s commercial terms, what is sent through the API is not used to train models. Nothing
          here asks who you are.
        </p>
        <p className="mt-3">Still, cover anything you would rather not send. Prices and pack sizes are all it needs.</p>
      </aside>
    </div>
  );
}

export function Reader() {
  const [state, setState] = useState<State>({ name: "idle" });
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<string | null>(null);

  const dropThumb = useCallback(() => {
    if (thumbRef.current) URL.revokeObjectURL(thumbRef.current);
    thumbRef.current = null;
  }, []);
  useEffect(() => dropThumb, [dropThumb]);

  const run = useCallback(
    async (request: () => Promise<ReadResult>, label: string, thumb: string | null, floorMs = 0) => {
      const startedAt = Date.now();
      setState({ name: "reading", label, thumb, startedAt });
      if (location.hash !== "#sample") top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      try {
        const [result] = await Promise.all([request(), new Promise((r) => setTimeout(r, floorMs))]);
        setState({ name: "done", result });
      } catch (err) {
        const why = err instanceof Error ? err.message : "unknown error";
        setState({
          name: "refused",
          message: `The page could not reach the reader (${why}). Try the sample invoice instead.`,
        });
      } finally {
        dropThumb();
        if (fileInput.current) fileInput.current.value = "";
        if (cameraInput.current) cameraInput.current.value = "";
      }
    },
    [dropThumb],
  );

  const sample = useCallback(
    () => run(() => fetchSample(), "Opening the sample invoice", null, SAMPLE_FLOOR_MS),
    [run],
  );

  const send = useCallback(
    async (file: File) => {
      const body = await shrink(file);
      if (body.size > MAX_BYTES) {
        // Refused here only to save the upload; the server refuses it too.
        setState({
          name: "refused",
          message: `That file is ${(body.size / 1048576).toFixed(1)} MB and the demo reads up to 4 MB. A single page, or a photo of it, is plenty.`,
        });
        return;
      }
      dropThumb();
      const thumb = file.type.startsWith("image/") ? URL.createObjectURL(body) : null;
      thumbRef.current = thumb;
      await run(() => readFile(body), `Reading ${file.name || "your invoice"}`, thumb);
    },
    [run, dropThumb],
  );

  // invoices.tasti.io/#sample opens straight onto the sample, for links in emails where
  // the reader has no invoice to hand.
  useEffect(() => {
    if (location.hash === "#sample") void sample();
  }, [sample]);

  const pick = () => fileInput.current?.click();

  return (
    <div ref={top} className="scroll-mt-24">
      <input
        ref={fileInput}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose an invoice file"
        data-testid="file-input"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          if (f) void send(f);
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-label="Take a photo of an invoice"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          if (f) void send(f);
        }}
      />

      {state.name === "idle" ? (
        <Idle
          onFile={(f) => void send(f)}
          onSample={() => void sample()}
          pick={pick}
          camera={() => cameraInput.current?.click()}
        />
      ) : null}

      {state.name === "reading" ? <Reading state={state} /> : null}

      {state.name === "done" ? <Results result={state.result} onAnother={pick} onSample={() => void sample()} /> : null}

      {state.name === "refused" ? (
        <div className="fade-up" style={delay(0)}>
          <div role="alert" className="flex gap-3 rounded-xl bg-surface-2 px-4 py-3 text-[14px] text-muted">
            <span className="mt-[7px] inline-block size-2 shrink-0 rounded-full bg-warn" />
            <p>{state.message}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="primary" onClick={pick}>
              Try another file
            </Button>
            <Button variant="default" onClick={() => void sample()}>
              Try the sample invoice
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
