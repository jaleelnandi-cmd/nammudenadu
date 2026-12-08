import "server-only";

import type {
  DirectoryListing,
  Driver,
  Town,
} from "@/db/schema";
import type {
  DirectoryListingDTO,
  DriverAdminDTO,
  DriverContact,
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
    sortOrder: row.sortOrder ?? null,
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

type SerializeOptions = {
  /** Include customer name / mobile. Drivers only get this after locking. */
  includeCustomer: boolean;
  /** Include accepted-driver contact details. */
  includeDriver: boolean;
};

