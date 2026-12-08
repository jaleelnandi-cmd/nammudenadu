export type BookingStatus = 'open' | 'locked' | 'completed' | 'cancelled';
export type ReviewSource = string;
import type {
  DirectoryCategory,
  VehicleCategory,
} from "@/db/schema";

/** Town / Village option in selectors and admin panel. */
export type TownDTO = {
  id: number;
  name: string;
  nameMl: string;
  slug: string;
  isActive: boolean;
};

/** Community directory entry (Global across all towns OR Town-specific). */
export type DirectoryListingDTO = {
  id: number;
  townId: number | null;
  townName: string;
  townNameMl: string;
  townSlug: string | null;
  isGlobal: boolean;
  category: DirectoryCategory;
  serviceType: string | null;
  name: string;
  address: string;
  phone: string;
  notes: string | null;
  isActive: boolean;
  sortOrder?: number | null;
  createdAt: string;
  updatedAt: string;
};

/** Driver info exposed to the public directory & to customers after locking. */
export type DriverContact = {
  id: number;
  name: string;
  mobile: string;
  vehicleNumber: string;
  vehicleNotes: string | null;
  vehicleCategory: VehicleCategory;
  townId: number | null;
  townName: string | null;
  townNameMl: string | null;
};

/** Full driver record for the admin panel (never includes the password hash). */
export type DriverAdminDTO = DriverContact & {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DriverSessionDTO = DriverContact & { isActive: boolean };

export type DriverRequestsResponse = {
  driver: DriverSessionDTO;
  serverTime: string;
};

export type DriverReviewsResponse = {
  driverId: number;
};

export type AdminOverviewResponse = {
  stats: {
    totalDrivers: number;
    activeDrivers: number;
    activeTrips: number;
    completedToday: number;
    totalTowns: number;
    totalListings: number;
  };
  serverTime: string;
};
