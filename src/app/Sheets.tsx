/**
 * The reading state: up to three pages fly in as a fanned stack, a scan line sweeps the
 * top sheet while the model reads, and when the answer is in the stack settles flat.
 * The idea comes from Tasti Desk, where files sent to Avo arrive the same way.
 */
import { vars } from "../ui/motion";

const FAN = [
  { x: 0, y: 0, r: 0 },
  { x: -14, y: 6, r: -7 },
  { x: 14, y: 10, r: 6 },
] as const;

/** A drawn invoice for sheets with no picture: header, a column of lines, a total. */
function Paper({ seed }: { seed: number }) {
  const widths = [78, 64, 82, 58, 70, 86, 60, 74];
  return (
    <span className="flex h-full flex-col gap-[7px] p-[11%]" aria-hidden="true">
      <span className="flex items-center justify-between">
        <span className="paper-line dark" style={{ width: "38%", height: 5 }} />
        <span className="paper-line" style={{ width: "22%" }} />
      </span>
      <span className="paper-line" style={{ width: "30%" }} />
      <span className="mt-[6%] block h-px bg-[#e6eaea]" />
      {widths.map((w, i) => (
        <span key={w} className="flex items-center gap-[6%]">
          <span className="paper-line" style={{ width: `${(widths[(i + seed) % widths.length] ?? w) - 16}%` }} />
          <span className="paper-line dark ml-auto" style={{ width: "14%" }} />
        </span>
      ))}
      <span className="mt-auto flex justify-end">
        <span className="paper-line dark" style={{ width: "30%", height: 5 }} />
      </span>
    </span>
  );
}

export function Sheets({
  thumb,
  reading,
  width = 132,
  label,
}: {
  thumb?: string | null;
  reading: boolean;
  width?: number;
  label: string;
}) {
  const w = width;
  const h = Math.round(w * 1.3);
  return (
    <span
      className={`sheets ${reading ? "" : "settled"}`}
      style={{ width: w + 40, height: h + 24 }}
      role="img"
      aria-label={label}
    >
      {[2, 1, 0].map((i) => {
        const f = FAN[i] ?? FAN[0];
        const top = i === 0;
        return (
          <span
            key={i}
            className={`sheet ${top && reading ? "scan" : ""}`}
            style={{
              width: w,
              height: h,
              left: 20,
              top: 8,
              ...vars({
                "--sx": `${f.x}px`,
                "--sy": `${f.y}px`,
                "--sr": `${f.r}deg`,
                "--sd": `${(2 - i) * 90}ms`,
                "--si": i,
              }),
            }}
          >
            {top && thumb ? <img src={thumb} alt="" /> : <Paper seed={i * 3} />}
          </span>
        );
      })}
    </span>
  );
}
