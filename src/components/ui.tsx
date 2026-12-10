import { IntroSplashOverlay } from "@/components/IntroSplashOverlay";
import Link from "next/link";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

import { SiteFooter } from "@/components/SiteFooter";
import type { VehicleCategory } from "@/db/schema";
import type { BookingStatus } from "@/lib/types";
import { getCategory } from "@/lib/categories";
import { STATUS_BADGE, STATUS_LABELS, formatMobile, telHref } from "@/lib/utils";

/* ------------------------------ App shell -------------------------------- */

export function AppShell({
  title,
  subtitle,
  back,
  right,
  wide = false,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** href for the back chevron */
  back?: string;
  right?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`mx-auto flex min-h-dvh w-full flex-col bg-white sm:my-6 sm:min-h-[calc(100dvh-3rem)] sm:rounded-3xl sm:shadow-xl sm:ring-1 sm:ring-slate-200 ${
        wide ? "max-w-3xl" : "max-w-md"
      }`}
    >
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-100 bg-white/90 px-4 py-3 backdrop-blur sm:rounded-t-3xl">
        {back ? (
          <Link
            href={back}
            aria-label="Back"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 active:bg-slate-200"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </Link>
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold leading-tight text-slate-900">{title}</h1>
          {subtitle ? (
            <p className="truncate text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {right}
          {back ? (
            <Link
              href="/"
              aria-label="Home â€“ à´¨à´®àµà´®àµà´Ÿàµ† à´¨à´¾à´Ÿàµ"
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100 active:bg-emerald-200"
            >
              <span aria-hidden="true">ðŸ </span>
              <span>Home</span>
            </Link>
          ) : null}
        </div>
      </header>
      <main className="flex-1 px-4 pb-10 pt-4">{children}</main>
      <SiteFooter />
    </div>
  );
}

/* ------------------------------- Buttons --------------------------------- */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success" | "outline";
type Size = "sm" | "md" | "lg";

const variantClasses: Record<Variant, string> = {
  primary:
    "bg-emerald-700 text-slate-900 hover:bg-emerald-800 active:bg-white shadow-sm shadow-emerald-700/20",
  secondary: "bg-white text-slate-900 hover:bg-slate-800 active:bg-slate-700",
  ghost: "bg-transparent text-slate-700 hover:bg-slate-100 active:bg-slate-200",
  danger: "bg-rose-600 text-slate-900 hover:bg-rose-700 active:bg-rose-800",
  success: "bg-green-600 text-slate-900 hover:bg-green-700 active:bg-green-800",
  outline:
    "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:bg-slate-100",
};

const sizeClasses: Record<Size, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm",
  lg: "h-13 px-5 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${variantClasses[variant]} ${sizeClasses[size]} ${extra}`;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}) {
  return (
    <button
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

/** Direct phone call button â€“ opens the device dialer (tel: link). */
export function CallButton({
  mobile,
  label = "Call",
  variant = "success",
  size = "md",
  className = "",
}: {
  mobile: string;
  label?: string;
  variant?: Variant;
  size?: Size;
  className?: string;
}) {
  return (
    <a href={telHref(mobile)} className={buttonClass(variant, size, className)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M6.6 10.8a15.1 15.1 0 006.6 6.6l2.2-2.2a1 1 0 011-.25c1.1.37 2.3.57 3.6.57a1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.3.2 2.5.57 3.6a1 1 0 01-.25 1L6.6 10.8z" />
      </svg>
      {label}
    </a>
  );
}

/* -------------------------------- Layout --------------------------------- */

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

export function SectionTitle({
  children,
  right,
}: {
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between first:mt-0">
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">{children}</h2>
      {right}
    </div>
  );
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

export function EmptyState({
  emoji,
  title,
  text,
  action,
}: {
  emoji: string;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
      <div className="text-4xl">{emoji}</div>
      <h3 className="mt-3 font-semibold text-slate-800">{title}</h3>
      {text ? <p className="mt-1 text-sm text-slate-500">{text}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Alert({
  kind = "info",
  children,
}: {
  kind?: "info" | "error" | "success" | "warning";
  children: ReactNode;
}) {
  const styles = {
    info: "bg-sky-50 text-sky-900 ring-sky-200",
    error: "bg-rose-50 text-rose-900 ring-rose-200",
    success: "bg-white text-emerald-900 ring-emerald-200",
    warning: "bg-white text-amber-900 ring-amber-200",
  }[kind];
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`rounded-xl px-3 py-2.5 text-sm ring-1 ${styles}`}>
      {children}
    </div>
  );
}

/* --------------------------------- Forms --------------------------------- */

export const inputClass =
  "block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 disabled:bg-slate-100";

export function Field({
  label,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-slate-700">
        {label}
        {required ? <span className="text-rose-600"> *</span> : <span className="font-normal text-slate-400"> (optional)</span>}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs font-medium text-rose-600">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-slate-500">{hint}</span>
      ) : null}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

/* -------------------------------- Badges --------------------------------- */

export function StatusBadge({
  status,
  labelOverride,
}: {
  status: BookingStatus;
  labelOverride?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STATUS_BADGE[status]}`}
    >
      {status === "open" ? (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white0 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-600" />
        </span>
      ) : status === "locked" ? (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white0 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
        </span>
      ) : null}
      {labelOverride ?? STATUS_LABELS[status]}
    </span>
  );
}

export function CategoryChip({ category }: { category: VehicleCategory }) {
  const meta = getCategory(category);
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
      <span aria-hidden="true">{meta?.emoji}</span>
      {meta?.name ?? category}
    </span>
  );
}

export function MobileText({ mobile }: { mobile: string }) {
  return <span className="font-mono tabular-nums">+91 {formatMobile(mobile)}</span>;
}

