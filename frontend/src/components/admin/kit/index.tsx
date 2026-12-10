"use client";

import Link from "next/link";
import { Calendar, Loader2 } from "lucide-react";
import { useId, type ReactNode } from "react";
import { useAdmin } from "@/lib/admin-i18n";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/lib/admin/types";

/** The page's title row: the heading on one side, filters and actions on the other. */
export function PageTitle({ title, aside, eyebrow }: { title: ReactNode; aside?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 pb-5 dark:border-white/8">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-2 text-sm text-muted">{eyebrow}</div> : null}
        <h1 className="ad-title">{title}</h1>
      </div>
      {aside ? <div className="flex flex-wrap items-center gap-2">{aside}</div> : null}
    </div>
  );
}

/**
 * A card in the dashboard: a header row (title + action) over a hairline that
 * bleeds to the card edges, then the content. Same surface in every section.
 */
export function Panel({
  title,
  action,
  children,
  className = "",
  bodyClassName = "",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    // min-w-0: inside a grid, a wide table must scroll in its panel, not stretch the page.
    <section className={`min-w-0 rounded-xl border border-ink/10 bg-panel p-4 sm:p-5 dark:border-white/8 ${className}`}>
      {title || action ? (
        <div className="-mx-4 mb-4 flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-ink/10 px-4 pb-3 sm:-mx-5 sm:px-5 dark:border-white/8">
          {title ? <h2 className="text-sm font-semibold tracking-tight">{title}</h2> : <span />}
          {action}
        </div>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/**
 * A card that holds a list: header (title, a count, actions), an optional
 * toolbar row for search and filters, the table flush to the edges, and a
 * footer (paging).
 */
export function TableCard({
  title,
  count,
  actions,
  toolbar,
  footer,
  children,
  className = "",
}: {
  title?: ReactNode;
  count?: ReactNode;
  actions?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 overflow-hidden rounded-xl border border-ink/10 bg-panel dark:border-white/8 ${className}`}>
      {title || actions ? (
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-5 py-3 dark:border-white/8">
          <div className="flex items-center gap-2">
            {title ? <h2 className="text-sm font-semibold tracking-tight">{title}</h2> : null}
            {count !== undefined && count !== null ? (
              <span className="rounded-full bg-ink/8 px-2 py-0.5 text-[11px] text-muted tabular-nums">{count}</span>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {toolbar ? <div className="flex flex-wrap items-end gap-2 border-b border-ink/10 px-5 py-3 dark:border-white/8">{toolbar}</div> : null}
      <div className="overflow-x-auto">{children}</div>
      {footer ? <div className="border-t border-ink/10 px-5 py-3 dark:border-white/8">{footer}</div> : null}
    </section>
  );
}

export function Skeleton({ className = "h-5 w-full" }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-xl bg-ink/8 ${className}`} />;
}

export function SkeletonRows({ rows = 5, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={`space-y-3 ${className}`} aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  );
}

/** An empty list or card: one quiet line in the middle. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-10 text-center text-sm text-muted">{children}</p>;
}

/** An empty table: the same line, with room around it. */
export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="px-6 py-14 text-center text-sm text-muted">{children}</p>;
}

/** The API's own message, in red. */
export function ErrorLine({ error }: { error: unknown }) {
  const { t } = useAdmin();
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <p role="alert" className="my-2 text-sm text-[#b02a26] dark:text-[#ff8f8a]">
      {t(message)}
    </p>
  );
}

export type Tone = "success" | "warning" | "danger" | "info" | "violet" | "accent" | "muted";
export const TONE: Record<Tone, string> = {
  success: "border-[#1f9d55]/30 bg-[#1f9d55]/10 text-[#16773f] dark:text-[#7ee2a8]",
  warning: "border-[#f5b301]/35 bg-[#f5b301]/10 text-[#a87900] dark:text-[#ffd45c]",
  danger: "border-[#d1342f]/30 bg-[#d1342f]/10 text-[#b02a26] dark:text-[#ff8f8a]",
  info: "border-[#0ea5b7]/30 bg-[#0ea5b7]/10 text-[#08788a] dark:text-[#6fe3f0]",
  violet: "border-[#7b5cff]/30 bg-[#7b5cff]/10 text-[#5a3fe0] dark:text-[#b9a8ff]",
  accent: "border-brand/40 bg-brand/15 text-accent dark:bg-brand/20",
  muted: "border-ink/15 bg-ink/6 text-muted",
};

/** A rounded state label with a dot (visible, hidden, active, expired…). */
export function Pill({ tone = "muted", children, dot = true }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${TONE[tone]}`}>
      {dot ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

/** A thin bar with its number beside it (stock left, usage, share). */
export function Meter({ value, max, label, tone = "accent" }: { value: number; max: number; label: ReactNode; tone?: "accent" | "success" | "warning" | "danger" }) {
  const fill = { accent: "bg-brand dark:bg-pale", success: "bg-[#1f9d55]", warning: "bg-[#f5b301]", danger: "bg-[#d1342f]" }[tone];
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-ink/10 sm:w-24" aria-hidden>
        <div className={`h-full rounded-full ${fill}`} style={{ width: `${value > 0 ? Math.max(3, pct) : 0}%` }} />
      </div>
      <span className="text-xs whitespace-nowrap text-muted tabular-nums">{label}</span>
    </div>
  );
}

/** A person's initials on a tinted square (customers, staff). */
export function Avatar({ name, className = "" }: { name: string; className?: string }) {
  const letters =
    name
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?";
  return (
    <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-lg border border-ink/10 bg-ink/6 text-[11px] font-semibold dark:border-white/10 ${className}`}>
      {letters}
    </span>
  );
}

const STATUS_TONE: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "border-[#f5b301]/30 bg-[#f5b301]/15 text-[#a87900] dark:text-[#ffd45c]",
  CONFIRMED: "border-brand/35 bg-brand/15 text-accent dark:bg-brand/20",
  PREPARING: "border-[#7b5cff]/30 bg-[#7b5cff]/14 text-[#5a3fe0] dark:text-[#b9a8ff]",
  SHIPPED: "border-[#0ea5b7]/30 bg-[#0ea5b7]/14 text-[#08788a] dark:text-[#6fe3f0]",
  DELIVERED: "border-[#1f9d55]/30 bg-[#1f9d55]/14 text-[#16773f] dark:text-[#7ee2a8]",
  CANCELLED: "border-ink/12 bg-ink/8 text-muted",
  REFUNDED: "border-[#d1342f]/30 bg-[#d1342f]/12 text-[#b02a26] dark:text-[#ff8f8a]",
};

/** Dot + fill colour per status, for rows and bars outside a badge. */
export const STATUS_DOT: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "bg-[#f5b301]",
  CONFIRMED: "bg-brand",
  PREPARING: "bg-[#7b5cff]",
  SHIPPED: "bg-[#0ea5b7]",
  DELIVERED: "bg-[#1f9d55]",
  CANCELLED: "bg-ink/30",
  REFUNDED: "bg-[#d1342f]",
};
export const STATUS_ROW: Record<OrderStatus, string> = STATUS_TONE;

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Waiting for payment",
  CONFIRMED: "Confirmed",
  PREPARING: "Preparing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useAdmin();
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${STATUS_TONE[status] ?? TONE.muted}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {t(STATUS_LABEL[status] ?? status)}
    </span>
  );
}

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  UNPAID: "Unpaid",
  PENDING: "Pending",
  PAID: "Paid",
  FAILED: "Failed",
  REFUNDED: "Refunded",
  PARTIALLY_REFUNDED: "Partly refunded",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH_ON_DELIVERY: "Cash on delivery",
  PAYMOB_CARD: "Card",
  MOBILE_WALLET: "Wallet",
};

const PAYMENT_TONE: Record<PaymentStatus, string> = {
  UNPAID: "text-muted",
  PENDING: "text-[#a87900] dark:text-[#ffd45c]",
  PAID: "text-[#16773f] dark:text-[#7ee2a8]",
  FAILED: "text-[#b02a26] dark:text-[#ff8f8a]",
  REFUNDED: "text-[#b02a26] dark:text-[#ff8f8a]",
  PARTIALLY_REFUNDED: "text-[#b02a26] dark:text-[#ff8f8a]",
};

/** Payment state as coloured text only. */
export function PaymentText({ status }: { status: PaymentStatus }) {
  const { t } = useAdmin();
  return <span className={`text-xs font-semibold ${PAYMENT_TONE[status] ?? "text-muted"}`}>{t(PAYMENT_LABEL[status] ?? status)}</span>;
}

/** Segmented tabs: a tray with the chosen one filled. `count` adds a small number pill. */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  icon,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string; count?: number | string }>;
  onChange: (value: T) => void;
  icon?: ReactNode;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="ad-tabs">
      {icon}
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} className="ad-tab" onClick={() => onChange(o.value)}>
          {o.label}
          {o.count !== undefined ? <span className="ad-count">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export type RangeDays = 7 | 30 | 90 | 365;

/** 7 / 30 / 90 days / 1 year, with a calendar icon. */
export function RangePicker({ value, onChange, options = [7, 30, 90, 365] }: { value: RangeDays; onChange: (d: RangeDays) => void; options?: readonly RangeDays[] }) {
  const { t } = useAdmin();
  const name: Record<RangeDays, string> = { 7: t("7 days"), 30: t("30 days"), 90: t("90 days"), 365: t("1 year") };
  return (
    <Segmented
      label={t("Period")}
      value={value}
      onChange={onChange}
      icon={<Calendar className="mx-1.5 size-4 shrink-0 text-muted" aria-hidden />}
      options={options.map((d) => ({ value: d, label: name[d] }))}
    />
  );
}

/** Previous / next with "page / pages" between. */
export function Pagination({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) {
  const { t } = useAdmin();
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={t("Pages")} className="flex items-center justify-between gap-3">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="ad-btn ad-btn-sm">
        {t("Previous")}
      </button>
      <span className="text-xs text-muted tabular-nums">{t("{page} / {total}", { page, total: totalPages })}</span>
      <button type="button" disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="ad-btn ad-btn-sm">
        {t("Next")}
      </button>
    </nav>
  );
}

const BTN: Record<"primary" | "secondary" | "ghost" | "danger", string> = {
  primary: "ad-btn-primary",
  secondary: "ad-btn",
  ghost: "ad-btn-ghost",
  danger: "ad-btn-danger",
};

export function Button({
  children,
  variant = "secondary",
  size,
  pending,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm";
  pending?: boolean;
}) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || pending}
      aria-busy={pending || undefined}
      className={`${BTN[variant]} ${size === "sm" ? "ad-btn-sm" : ""} ${className}`}
    >
      {pending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "secondary",
  size,
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm";
  className?: string;
}) {
  return (
    <Link href={href} className={`${BTN[variant]} ${size === "sm" ? "ad-btn-sm" : ""} ${className}`}>
      {children}
    </Link>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: (id: string, describedBy?: string) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="ad-label">
        {label}
      </label>
      {children(id, [hintId, errId].filter(Boolean).join(" ") || undefined)}
      {hint ? (
        <small id={hintId} className="mt-1 block text-[11px] text-muted">
          {hint}
        </small>
      ) : null}
      {error ? (
        <small id={errId} className="mt-1 block text-xs text-[#b02a26] dark:text-[#ff8f8a]" role="alert">
          {error}
        </small>
      ) : null}
    </div>
  );
}

/** A switch: the track fills with the brand colour when on. */
export function Toggle({ checked, onChange, label, disabled, hideLabel }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; hideLabel?: boolean }) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-2.5 text-sm select-none ${disabled ? "pointer-events-none opacity-50" : ""}`}>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="relative inline-block h-5 w-9 shrink-0 rounded-full bg-ink/20 transition-colors peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 after:absolute after:start-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-panel after:shadow-sm after:transition-transform peer-checked:after:translate-x-4 rtl:peer-checked:after:-translate-x-4 dark:after:bg-haze"
      />
      <span className={hideLabel ? "sr-only" : ""}>{label}</span>
    </label>
  );
}

/** Live confirmation line for screen readers and sighted users. */
export function StatusLine({ message, tone = "ok" }: { message?: string | null; tone?: "ok" | "error" }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={`min-h-0 text-sm empty:hidden ${tone === "error" ? "text-[#b02a26] dark:text-[#ff8f8a]" : "text-[#16773f] dark:text-[#7ee2a8]"} ${message ? "mt-3" : ""}`}
    >
      {message ?? ""}
    </p>
  );
}

/** A small square icon button for a card's header. */
export function IconButton({ label, children, onClick, className = "" }: { label: string; children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-ink/8 hover:text-ink ${className}`}
    >
      {children}
    </button>
  );
}

/** Piasters <-> EGP text for form inputs */
export const toEgp = (cents: number | null | undefined) =>
  cents === null || cents === undefined ? "" : String(Math.round(cents) / 100);
export const toCents = (egp: string): number | null => {
  const v = egp.trim().replace(/,/g, "");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
