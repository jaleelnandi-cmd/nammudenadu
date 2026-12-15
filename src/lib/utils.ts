import type { BookingStatus } from "@/lib/types";

/** Short human-friendly reference derived from the booking UUID. */
export function bookingRef(id: string) {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

export function telHref(phone: string) {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  // 10-digit Indian mobile starting with 6-9 gets +91 prefix
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `tel:+91${digits}`;
  if (trimmed.startsWith("+")) return `tel:+${digits}`;
  return `tel:${digits}`;
}

export function formatMobile(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  }
  return phone;
}

export function displayPhone(phone: string) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits || String(phone || "").trim();
}

const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return dateTimeFormatter.format(date);
}

export function timeAgo(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  const diff = Math.max(0, Date.now() - date.getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export const STATUS_LABELS: Record<BookingStatus, string> = {
  open: "Waiting for driver",
  locked: "Driver accepted",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const STATUS_BADGE: Record<BookingStatus, string> = {
  open: "bg-amber-100 text-amber-800 ring-amber-200",
  locked: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  completed: "bg-slate-200 text-slate-700 ring-slate-300",
  cancelled: "bg-rose-100 text-rose-800 ring-rose-200",
};
