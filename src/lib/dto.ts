import "server-only";

import type {
  Booking,
  DirectoryListing,
  Driver,
  DriverReview,
  Town,
} from "@/db/schema";
import type {
  BookingDTO,
  BookingReviewDTO,
  DirectoryListingDTO,
  DriverAdminDTO,
  DriverContact,
  PublicReviewDTO,
  TownDTO,
} from "@/lib/types";
import { bookingRef } from "@/lib/utils";

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export function toTownDTO(row: Town): TownDTO {
  return {
    id: row.id,
    name: row.name,
    nameMl: row.nameMl,
    slug: row.slug,
    isActive: row.isActive,
  };
}

export function toDirectoryListingDTO(
  row: DirectoryListing,
  town?: Pick<Town, "name" | "nameMl" | "slug"> | null,
): DirectoryListingDTO {
  const globalEntry = row.isGlobal || !row.townId || !town;
  return {
    id: row.id,
    townId: globalEntry ? null : row.townId,
    townName: globalEntry ? "All Towns (Common)" : town.name,
    townNameMl: globalEntry ? "എല്ലാ പ്രദേശങ്ങൾക്കും" : town.nameMl,
    townSlug: globalEntry ? null : town.slug,
    isGlobal: Boolean(row.isGlobal),
    category: row.category,
    serviceType: row.serviceType ?? null,
    name: row.name,
    address: row.address,
    phone: row.phone,
    notes: row.notes,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Minimal driver columns that are safe to expose. */
export type DriverContactRow = Pick<
  Driver,
  | "id"
  | "name"
  | "mobile"
  | "vehicleNumber"
  | "vehicleNotes"
  | "vehicleCategory"
  | "townId"
  | "averageRating"
  | "reviewCount"
>;

export function toDriverContact(
  row: DriverContactRow,
  town?: Pick<Town, "name" | "nameMl"> | null,
): DriverContact {
  return {
    id: row.id,
    name: row.name,
    mobile: row.mobile,
    vehicleNumber: row.vehicleNumber,
    vehicleNotes: row.vehicleNotes,
    vehicleCategory: row.vehicleCategory,
    townId: row.townId ?? null,
    townName: town?.name ?? null,
    townNameMl: town?.nameMl ?? null,
    averageRating: Number(row.averageRating ?? 0),
    reviewCount: Number(row.reviewCount ?? 0),
  };
}

export function toDriverAdminDTO(
  row: Driver,
  town?: Pick<Town, "name" | "nameMl"> | null,
): DriverAdminDTO {
  return {
    ...toDriverContact(row, town),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toBookingReviewDTO(row: DriverReview): BookingReviewDTO {
  return {
    id: row.id,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toPublicReviewDTO(row: DriverReview): PublicReviewDTO {
  return {
    ...toBookingReviewDTO(row),
    customerName: row.customerName?.trim() || "Verified Customer",
    source: row.source,
  };
}

type SerializeOptions = {
  /** Include customer name / mobile. Drivers only get this after locking. */
  includeCustomer: boolean;
  /** Include accepted-driver contact details. */
  includeDriver: boolean;
};

export function serializeBooking(
  booking: Booking,
  driver: DriverContactRow | null,
  opts: SerializeOptions,
  review?: DriverReview | null,
  bookingTown?: Pick<Town, "name" | "nameMl"> | null,
  driverTown?: Pick<Town, "name" | "nameMl"> | null,
): BookingDTO {
  const showDriver =
    opts.includeDriver &&
    driver &&
    (booking.status === "locked" || booking.status === "completed");

  return {
    id: booking.id,
    ref: bookingRef(booking.id),
    category: booking.category,
    townId: booking.townId ?? null,
    townName: bookingTown?.name ?? null,
    pickupLocation: booking.pickupLocation,
    dropLocation: booking.dropLocation,
    isNow: booking.isNow,
    scheduledAt: iso(booking.scheduledAt),
    notes: booking.notes,
    customerMobile: opts.includeCustomer ? booking.customerMobile : null,
    customerName: opts.includeCustomer ? booking.customerName : null,
    status: booking.status,
    createdAt: booking.createdAt.toISOString(),
    lockedAt: iso(booking.lockedAt),
    completedAt: iso(booking.completedAt),
    cancelledAt: iso(booking.cancelledAt),
    driver: showDriver && driver ? toDriverContact(driver, driverTown) : null,
    review: review ? toBookingReviewDTO(review) : null,
  };
}
