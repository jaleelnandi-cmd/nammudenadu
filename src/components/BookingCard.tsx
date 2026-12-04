import type { ReactNode } from "react";

import { DriverRatingBadge, StarRow } from "@/components/StarRating";
import { CallButton, CategoryChip, MobileText, StatusBadge } from "@/components/ui";
import type { BookingDTO } from "@/lib/types";
import { formatDateTime, timeAgo } from "@/lib/utils";

/**
 * Shared booking details block used by the customer tracker, the driver
 * dashboard and the admin overview. Callers pass action buttons as children.
 */
export function BookingCard({
  booking,
  showCustomer = false,
  showDriver = false,
  highlight = false,
  statusLabelOverride,
  children,
}: {
  booking: BookingDTO;
  showCustomer?: boolean;
  showDriver?: boolean;
  highlight?: boolean;
  statusLabelOverride?: string;
  children?: ReactNode;
}) {
  return (
    <article
      className={`rounded-2xl border bg-white p-4 shadow-sm ${
        highlight ? "border-emerald-300 ring-2 ring-emerald-100" : "border-slate-200"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryChip category={booking.category} />
          {booking.townName ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
              📍 {booking.townName}
            </span>
          ) : null}
          <span className="text-xs text-slate-500">#{booking.ref}</span>
        </div>
        <StatusBadge status={booking.status} labelOverride={statusLabelOverride} />
      </div>

      <dl className="mt-3 space-y-2 text-sm">
        <Row icon="📍" label="Pickup" value={booking.pickupLocation} />
        <Row icon="🏁" label="Drop" value={booking.dropLocation} />
        <Row
          icon="🕒"
          label="Time"
          value={
            booking.isNow ? (
              <span className="font-semibold text-emerald-700">Now (ASAP)</span>
            ) : (
              formatDateTime(booking.scheduledAt)
            )
          }
        />
        {booking.notes ? <Row icon="📝" label="Notes" value={booking.notes} /> : null}
      </dl>

      {showCustomer && booking.customerMobile ? (
        <ContactBlock
          title="Customer"
          name={booking.customerName ?? "Customer"}
          mobile={booking.customerMobile}
          callLabel="Call Customer"
        />
      ) : null}

      {showDriver && booking.driver ? (
        <ContactBlock
          title="Driver"
          name={booking.driver.name}
          mobile={booking.driver.mobile}
          callLabel="Call Driver"
          badge={
            <DriverRatingBadge
              averageRating={booking.driver.averageRating}
              reviewCount={booking.driver.reviewCount}
              compact
            />
          }
          extra={
            <>
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                {booking.driver.vehicleNumber}
              </span>
              {booking.driver.vehicleNotes ? (
                <span className="text-xs text-slate-500">{booking.driver.vehicleNotes}</span>
              ) : null}
            </>
          }
        />
      ) : null}

      {booking.review ? (
        <div className="mt-3 rounded-xl bg-amber-50/80 px-3 py-2.5 ring-1 ring-amber-200/80">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
              Trip Rating
            </span>
            <div className="flex items-center gap-1.5">
              <StarRow rating={booking.review.rating} size="sm" />
              <span className="text-xs font-bold text-slate-800 tabular-nums">
                {booking.review.rating}/5
              </span>
            </div>
          </div>
          {booking.review.comment ? (
            <p className="mt-1 text-xs text-slate-700">“{booking.review.comment}”</p>
          ) : null}
        </div>
      ) : null}

      <p className="mt-3 text-[11px] text-slate-400">
        Requested {timeAgo(booking.createdAt)}
        {booking.lockedAt ? ` · accepted ${timeAgo(booking.lockedAt)}` : ""}
        {booking.completedAt ? ` · completed ${timeAgo(booking.completedAt)}` : ""}
      </p>

      {children ? <div className="mt-3 flex flex-wrap gap-2">{children}</div> : null}
    </article>
  );
}

function Row({ icon, label, value }: { icon: string; label: string; value: ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-slate-500">
        <span aria-hidden="true">{icon}</span> {label}
      </dt>
      <dd className="min-w-0 flex-1 break-words font-medium text-slate-800">{value}</dd>
    </div>
  );
}

function ContactBlock({
  title,
  name,
  mobile,
  callLabel,
  badge,
  extra,
}: {
  title: string;
  name: string;
  mobile: string;
  callLabel: string;
  badge?: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div className="mt-3 rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-100">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">{title}</p>
        {badge}
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">{name}</p>
          <p className="text-sm text-slate-700">
            <MobileText mobile={mobile} />
          </p>
          {extra ? <div className="mt-1 flex flex-wrap items-center gap-2">{extra}</div> : null}
        </div>
        <CallButton mobile={mobile} label={callLabel} size="md" />
      </div>
    </div>
  );
}
