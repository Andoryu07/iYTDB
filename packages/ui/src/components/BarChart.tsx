import { useEffect, useId, useRef, useState } from "react";

export interface Bar {
  key: string;
  /** Short axis label. */
  label: string;
  value: number;
  /** Full label for the tooltip and table (defaults to label). */
  title?: string;
}

export interface BarChartProps {
  bars: Bar[];
  /** Accessible name, also used as the table caption. */
  name: string;
  formatValue(v: number): string;
  /** Picks a "nice" axis maximum and ticks for the data maximum. */
  ticks?(max: number): number[];
  height?: number;
  /** Show every n-th x label (computed from width when omitted). */
  labelEvery?: number;
}

const PAD = { top: 12, right: 8, bottom: 24, left: 48 };
const MAX_BAR = 24;
const GAP = 2;

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function defaultTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  return [0, step, step * 2, step * 3].filter((t, i) => i === 0 || t - step < max);
}

/** Time-friendly ticks for values in seconds: minute/hour multiples. */
export function durationTicks(max: number): number[] {
  const steps = [60, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400];
  const step = steps.find((s) => s * 3 >= max) ?? Math.ceil(max / 3 / 86400) * 86400;
  const out = [0];
  for (let t = step; t - step < max; t += step) out.push(t);
  return out.length > 1 ? out : [0, step];
}

/** Path for a bar with a 4px rounded top and a square baseline. */
function barPath(x: number, y: number, w: number, h: number): string {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Single-series column chart with hover tooltips and a table view. */
export function BarChart({ bars, name, formatValue, ticks = defaultTicks, height = 200, labelEvery }: BarChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const id = useId();

  const max = Math.max(0, ...bars.map((b) => b.value));
  const tickValues = ticks(max);
  const top = tickValues[tickValues.length - 1] || 1;
  const innerW = Math.max(10, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const band = innerW / Math.max(1, bars.length);
  const barW = Math.max(1, Math.min(MAX_BAR, band - GAP));
  const every = labelEvery ?? Math.max(1, Math.ceil(bars.length / Math.max(1, Math.floor(innerW / 56))));
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
  const hovered = hover === null ? null : bars[hover];

  return (
    <div className="chart" ref={ref}>
      {table ? (
        <div className="chart-table">
          <table>
            <caption className="sr-only">{name}</caption>
            <thead>
              <tr>
                <th scope="col">Period</th>
                <th scope="col">Value</th>
              </tr>
            </thead>
            <tbody>
              {bars.map((b) => (
                <tr key={b.key}>
                  <td>{b.title ?? b.label}</td>
                  <td className="num">{formatValue(b.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ position: "relative" }}>
          <svg width={width} height={height} role="img" aria-labelledby={`${id}-t`} onMouseLeave={() => setHover(null)}>
            <title id={`${id}-t`}>{name}</title>
            {tickValues.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="grid-line" />
                <text x={PAD.left - 8} y={y(t)} className="axis-label" textAnchor="end" dominantBaseline="middle">
                  {formatValue(t)}
                </text>
              </g>
            ))}
            {bars.map((b, i) => {
              const cx = PAD.left + band * i + band / 2;
              const yy = y(b.value);
              return (
                <g key={b.key}>
                  <path d={barPath(cx - barW / 2, yy, barW, PAD.top + innerH - yy)} className={hover === i ? "bar active" : "bar"} />
                  {/* Hit target: the whole band, taller than the bar. */}
                  <rect
                    x={PAD.left + band * i}
                    y={PAD.top}
                    width={band}
                    height={innerH}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${b.title ?? b.label}: ${formatValue(b.value)}`}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                  />
                  {i % every === 0 && (
                    <text x={cx} y={height - 6} className="axis-label" textAnchor="middle">
                      {b.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {hovered && hover !== null && (
            <div
              className="tooltip"
              style={{
                left: Math.min(Math.max(PAD.left + band * hover + band / 2, 70), width - 70),
                top: Math.max(0, y(hovered.value) - 8),
              }}
            >
              <div className="muted small">{hovered.title ?? hovered.label}</div>
              <strong className="num">{formatValue(hovered.value)}</strong>
            </div>
          )}
        </div>
      )}
      <div className="chart-tools">
        <button type="button" className="btn ghost small" aria-pressed={table} onClick={() => setTable((t) => !t)}>
          {table ? "Show chart" : "Show table"}
        </button>
      </div>
    </div>
  );
}
