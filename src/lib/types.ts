import type {
  BookingStatus,
  DirectoryCategory,
  ReviewSource,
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
  averageRating: number;
  reviewCount: number;
};

/** Review summary attached to a specific booking. */
export type BookingReviewDTO = {
  id: number;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Public review item shown on a driver's profile/reviews modal (never exposes mobile). */
export type PublicReviewDTO = BookingReviewDTO & {
  customerName: string;
  source: ReviewSource;
};

/** Booking as returned by the API (dates serialised to ISO strings). */
export type BookingDTO = {
  id: string;
  ref: string;
  category: VehicleCategory;
  townId: number | null;
  townName: string | null;
  pickupLocation: string;
  dropLocation: string;
  isNow: boolean;
  scheduledAt: string | null;
  notes: string | null;
  /** Hidden (null) for drivers until they lock the order. */
  customerMobile: string | null;
  customerName: string | null;
  status: BookingStatus;
  createdAt: string;
  lockedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  /** Populated once a driver has accepted the booking. */
  driver: DriverContact | null;
  /** Customer rating & review submitted for this trip, if any. */
  review: BookingReviewDTO | null;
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
  open: BookingDTO[];
  active: BookingDTO[];
  recent: BookingDTO[];
  serverTime: string;
};

export type DriverReviewsResponse = {
  driverId: number;
  averageRating: number;
  reviewCount: number;
  reviews: PublicReviewDTO[];
  myRecentCallReview: BookingReviewDTO | null;
};

export type AdminOverviewResponse = {
  stats: {
    totalDrivers: number;
    activeDrivers: number;
    openBookings: number;
    activeTrips: number;
    completedToday: number;
    totalTowns: number;
    totalListings: number;
  };
  activeTrips: BookingDTO[];
  recentBookings: BookingDTO[];
  serverTime: string;
};
