"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { useAdmin } from "@/lib/admin-i18n";

export interface TrendPoint {
  bucket: string;
  revenueCents: number;
  orders: number;
}

/**
 * Revenue per period as one smooth line over a soft fill (SVG, no library).
 * Hovering or tapping a period moves a guide and shows its revenue and order
 * count; the latest period is shown by default. The same numbers are in a
 * hidden table for screen readers. Time runs left to right in both languages.
 */
export function TrendChart({ points, granularity }: { points: TrendPoint[]; granularity: string }) {
  const { money, t, lang } = useAdmin();
  const id = useId().replace(/:/g, "");
  const W = 720;
  const H = 220;
  const pad = { x: 8, top: 44, bottom: 12 };
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.revenueCents)) * 1.1;

  const xy = useMemo(() => {
    const step = (W - pad.x * 2) / Math.max(1, points.length - 1);
    return points.map((p, i) => ({
      x: points.length === 1 ? W / 2 : pad.x + i * step,
      y: H - pad.bottom - ((H - pad.top - pad.bottom) * p.revenueCents) / max,
    }));
  }, [points, max, pad.x, pad.top, pad.bottom]);

  const line = useMemo(() => {
    if (!xy.length) return "";
    let d = `M ${xy[0].x} ${xy[0].y}`;
    for (let i = 0; i < xy.length - 1; i++) {
      const a = xy[i];
      const b = xy[i + 1];
      const mx = (a.x + b.x) / 2;
      d += ` C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
    }
    return d;
  }, [xy]);
  const area = xy.length ? `${line} L ${xy[xy.length - 1].x} ${H - pad.bottom} L ${xy[0].x} ${H - pad.bottom} Z` : "";

  const day = (bucket: string) =>
    new Intl.DateTimeFormat(
      lang === "ar" ? "ar-EG-u-nu-latn" : "en-EG",
      granularity === "month" ? { month: "short", year: "numeric", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" },
    ).format(new Date(bucket.length === 10 ? `${bucket}T00:00:00Z` : bucket));

  const at = hover ?? points.length - 1;
  const p = points[at];
  const dot = xy[at];
  const ticks =
    points.length > 1
      ? [...new Set([0, Math.round((points.length - 1) / 3), Math.round(((points.length - 1) * 2) / 3), points.length - 1])]
      : [0];

  if (!points.length) return null;
  return (
    <figure dir="ltr" aria-labelledby={`${id}-cap`} className="m-0">
      <figcaption id={`${id}-cap`} className="sr-only">
        {t("Sales over time")}
      </figcaption>
      <div className="relative h-56" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full overflow-visible" aria-hidden preserveAspectRatio="none">
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.32" />
              <stop offset="65%" stopColor="var(--color-brand)" stopOpacity="0.07" />
              <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((f) => {
            const y = pad.top + (H - pad.top - pad.bottom) * (1 - f);
            return <line key={f} x1="0" x2={W} y1={y} y2={y} className="stroke-ink/10" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />;
          })}
          <line x1="0" x2={W} y1={H - pad.bottom} y2={H - pad.bottom} className="stroke-ink/20" vectorEffect="non-scaling-stroke" />
          <path d={area} fill={`url(#${id}-fill)`} />
          <path d={line} fill="none" className="stroke-brand-deep dark:stroke-pale" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {dot ? (
            <line x1={dot.x} x2={dot.x} y1={pad.top} y2={H - pad.bottom} className="stroke-brand/60 dark:stroke-pale/50" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          ) : null}
        </svg>
        {dot ? (
          <span
            aria-hidden
            className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-panel bg-brand-deep shadow-[0_0_0_4px_rgb(249_157_88/0.22)] dark:bg-pale"
            style={{ left: `${(dot.x / W) * 100}%`, top: `${(dot.y / H) * 100}%` }}
          />
        ) : null}
        {p && dot ? (
          <div
            aria-hidden
            className={`pointer-events-none absolute top-0 z-10 rounded-md border border-ink/12 bg-canvas px-2 py-1 text-xs whitespace-nowrap shadow-md ${
              dot.x / W < 0.3 ? "" : dot.x / W > 0.7 ? "-translate-x-full" : "-translate-x-1/2"
            }`}
            style={{ left: `${(dot.x / W) * 100}%` }}
          >
            <span className="font-semibold tabular-nums">{money(p.revenueCents)}</span>
            <span className="text-muted">
              {" "}
              · {day(p.bucket)} · {t("{n} orders", { n: p.orders })}
            </span>
          </div>
        ) : null}
        <div className="absolute inset-0 flex">
          {points.map((pt, i) => (
            <span key={pt.bucket} className="h-full flex-1" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted tabular-nums" aria-hidden>
        {ticks.map((i) => (
          <span key={i} className={i === at ? "font-semibold text-ink" : ""}>
            {day(points[i].bucket)}
          </span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <tbody>
            {points.map((pt) => (
              <tr key={pt.bucket}>
                <th scope="row">{day(pt.bucket)}</th>
                <td>{money(pt.revenueCents)}</td>
                <td>{pt.orders}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

export interface BarRow {
  key: string;
  label: ReactNode;
  /** Sets the bar length (relative to the largest row). */
  value: number;
  /** What the reader sees, e.g. "12,400 EGP". Defaults to format(value). */
  valueText?: string;
  /** Second line under the label, e.g. "18 orders · 32% of sales". */
  sub?: string;
}

/**
 * Ranked horizontal bars: label and value as text, the bar only shows size.
 * One hue (magnitude, not identity). Bars start at the reading edge. The same
 * numbers are in a table for screen readers.
 */
export function BarList({ rows, format = String, caption = "" }: { rows: BarRow[]; format?: (n: number) => string; caption?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const text = (r: BarRow) => r.valueText ?? format(r.value);
  return (
    <>
      <ul className="space-y-4" aria-hidden>
        {rows.map((r) => (
          <li key={r.key} title={[typeof r.label === "string" ? r.label : "", text(r), r.sub].filter(Boolean).join(" · ")}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">{r.label}</span>
              <span className="shrink-0 font-semibold tabular-nums">{text(r)}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10">
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-700 ease-float dark:bg-pale"
                style={{ width: `${Math.max(r.value > 0 ? 1.5 : 0, (r.value / max) * 100)}%` }}
              />
            </div>
            {r.sub ? <p className="mt-1 text-xs text-muted tabular-nums">{r.sub}</p> : null}
          </li>
        ))}
      </ul>
      <div className="sr-only">
        <table>
          {caption ? <caption>{caption}</caption> : null}
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.label}</th>
                <td>{text(r)}</td>
                {r.sub ? <td>{r.sub}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/**
 * Rounded columns for counts (visitors per day, busiest weekdays). Hover or
 * focus a column to read it; the latest column is shown by default.
 */
export function ColumnChart({
  columns,
  describe,
  caption,
  height = "h-44",
}: {
  columns: Array<{ key: string; label: string; value: number }>;
  describe: (i: number) => string;
  caption: string;
  height?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...columns.map((c) => c.value));
  const at = hover ?? columns.length - 1;
  const every = Math.max(1, Math.ceil(columns.length / 8));
  if (!columns.length) return null;
  return (
    <figure dir="ltr" className="m-0">
      <figcaption className="sr-only">{caption}</figcaption>
      <p className="mb-3 min-h-5 text-sm tabular-nums" aria-live="polite">
        {describe(at)}
      </p>
      <div className={`flex items-end gap-[3px] ${height}`} onMouseLeave={() => setHover(null)}>
        {columns.map((c, i) => (
          <button
            key={c.key}
            type="button"
            aria-label={describe(i)}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            className="group flex h-full min-w-0 flex-1 items-end"
          >
            <span
              className={`block w-full rounded-t-[4px] transition-colors ${i === at ? "bg-brand-deep dark:bg-pale" : "bg-brand/55 group-hover:bg-brand dark:bg-pale/45"}`}
              style={{ height: `${c.value > 0 ? Math.max(3, (c.value / max) * 100) : 1.5}%` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-[3px] text-[11px] text-muted tabular-nums" aria-hidden>
        {columns.map((c, i) => (
          <span key={c.key} className={`flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap ${i === at ? "font-semibold text-ink" : ""}`}>
            {i % every === 0 || i === columns.length - 1 ? c.label : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}
