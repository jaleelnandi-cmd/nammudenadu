import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Vehicle categories offered by the village transport sub-module ("നാട്ടുവണ്ടി").
 * These values are shared by drivers (their assigned category) and bookings
 * (the category the customer requested). A driver only ever sees bookings
 * that match his/her own category.
 */
export const vehicleCategoryEnum = pgEnum("vehicle_category", [
  "auto",
  "car",
  "traveller",
  "bus",
  "goods",
]);

/**
 * Community directory categories for "നമ്മുടെ നാട്" (Nammude Nadu).
 *   - Global/Common across all towns: government, school, emergency, hospital, hotel, service
 *   - Town/Village-specific: shop (plus Vehicles / നാട്ടുവണ്ടി in drivers/bookings)
 */
export const directoryCategoryEnum = pgEnum("directory_category", [
  "government",
  "school",
  "emergency",
  "hospital",
  "shop",
  "hotel",
  "service",
]);

/**
 * Booking lifecycle:
 *   open      -> visible to every active driver in that category
 *   locked    -> atomically accepted by exactly one driver (Active / Locked)
 *   completed -> driver marked the trip as finished
 *   cancelled -> customer cancelled while it was still open
 */
export const bookingStatusEnum = pgEnum("booking_status", [
  "open",
  "locked",
  "completed",
  "cancelled",
]);

/** How a customer rating was originated: from a booked trip or a direct phone call. */
export const reviewSourceEnum = pgEnum("review_source", ["booking", "call"]);

/**
 * Towns / Villages managed dynamically by the Admin (e.g., Moodadi, Thikkodi, Payyoli, Nandi Bazar).
 */
export const towns = pgTable(
  "towns",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    nameMl: varchar("name_ml", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("towns_active_name_idx").on(table.isActive, table.name)],
);

/**
 * Community directory listings:
 *  - Global / Common across ALL towns (`isGlobal = true`, `townId = null` or optional):
 *      government, school, emergency, hospital, hotel, service
 *  - Town / Village-specific (`isGlobal = false`, `townId` required):
 *      shop
 */
export const directoryListings = pgTable(
  "directory_listings",
  {
    id: serial("id").primaryKey(),
    townId: integer("town_id").references(() => towns.id, {
      onDelete: "cascade",
    }),
    isGlobal: boolean("is_global").notNull().default(false),
    category: directoryCategoryEnum("category").notNull(),
    /** Sub-category for `service` listings (e.g. workshop, ac, fridge_washing_machine, dish, cctv, other). */
    serviceType: varchar("service_type", { length: 64 }),
    name: varchar("name", { length: 180 }).notNull(),
    address: text("address").notNull(),
    phone: varchar("phone", { length: 24 }).notNull(),
    notes: text("notes"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("directory_town_cat_active_idx").on(
      table.townId,
      table.category,
      table.isActive,
    ),
    index("directory_cat_active_idx").on(table.category, table.isActive),
    index("directory_global_cat_active_idx").on(
      table.isGlobal,
      table.category,
      table.isActive,
    ),
  ],
);

/** Admin accounts (seeded from env on first start, see src/db/seed.ts). */
export const admins = pgTable("admins", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 64 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  /**
   * Secret recovery mobile. Used ONLY by /api/admin/recover to verify the
   * admin before resetting the admin ID or password. It is never returned by
   * any API or rendered in any page.
   */
  recoveryMobile: varchar("recovery_mobile", { length: 15 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Revocable admin sessions. Only SHA-256 token digests are stored; the random
 * bearer/cookie value is never persisted in plaintext. Existing business
 * tables are unchanged. The credential fingerprint invalidates sessions after
 * an admin password reset without adding columns to the admins table.
 */
export const adminSessions = pgTable(
  "admin_sessions",
  {
    tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
    adminId: integer("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    credentialFingerprint: varchar("credential_fingerprint", {
      length: 64,
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    index("admin_sessions_admin_idx").on(table.adminId),
    index("admin_sessions_expires_idx").on(table.expiresAt),
  ],
);

/**
 * Drivers are created ONLY by the admin. The mobile number is the login ID.
 * `sessionVersion` is embedded in the driver's session token; bumping it
 * (e.g. on password reset) invalidates every previously issued token.
 * `averageRating` and `reviewCount` are recalculated transactionally whenever
 * a customer submits or updates a review.
 * `townId` optionally associates the driver with a primary town/village.
 */
export const drivers = pgTable(
  "drivers",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    mobile: varchar("mobile", { length: 15 }).notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    vehicleCategory: vehicleCategoryEnum("vehicle_category").notNull(),
    vehicleNumber: varchar("vehicle_number", { length: 32 }).notNull(),
    vehicleNotes: text("vehicle_notes"),
    townId: integer("town_id").references(() => towns.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
    sessionVersion: integer("session_version").notNull().default(1),
    averageRating: doublePrecision("average_rating").notNull().default(0),
    reviewCount: integer("review_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("drivers_category_active_idx").on(
      table.vehicleCategory,
      table.isActive,
    ),
    index("drivers_town_category_active_idx").on(
      table.townId,
      table.vehicleCategory,
      table.isActive,
    ),
  ],
);

/**
 * Bookings are created by anonymous customers (no account). The UUID id acts
 * as an unguessable tracking reference that is stored on the customer's device.
 */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    category: vehicleCategoryEnum("category").notNull(),
    townId: integer("town_id").references(() => towns.id, {
      onDelete: "set null",
    }),
    pickupLocation: text("pickup_location").notNull(),
    dropLocation: text("drop_location").notNull(),
    /** true => "Now"; false => see scheduledAt */
    isNow: boolean("is_now").notNull().default(true),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    notes: text("notes"),
    customerMobile: varchar("customer_mobile", { length: 15 }).notNull(),
    customerName: varchar("customer_name", { length: 120 }),
    status: bookingStatusEnum("status").notNull().default("open"),
    driverId: integer("driver_id").references(() => drivers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (table) => [
    // Driver dashboard: "open bookings in my category, newest first"
    index("bookings_category_status_idx").on(
      table.category,
      table.status,
      table.createdAt,
    ),
    index("bookings_town_category_status_idx").on(
      table.townId,
      table.category,
      table.status,
      table.createdAt,
    ),
    // Driver "My Active Trips"
    index("bookings_driver_status_idx").on(table.driverId, table.status),
    index("bookings_created_at_idx").on(table.createdAt),
    // Sequential trip lock rule: a driver may have at most ONE active ('locked') trip at a time.
    uniqueIndex("bookings_one_active_per_driver_idx")
      .on(table.driverId)
      .where(sql`${table.status} = 'locked' and ${table.driverId} is not null`),
  ],
);

/**
 * Call records created when a customer initiates a direct phone call to a
 * driver from the directory/card (or logs a call during post-call rating).
 */
export const driverCalls = pgTable(
  "driver_calls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    driverId: integer("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "cascade" }),
    customerMobile: varchar("customer_mobile", { length: 15 }),
    customerName: varchar("customer_name", { length: 120 }),
    deviceId: varchar("device_id", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("driver_calls_driver_created_idx").on(table.driverId, table.createdAt),
    index("driver_calls_device_driver_idx").on(table.deviceId, table.driverId),
  ],
);

/**
 * Customer star ratings (1..5) and optional short reviews/feedback for drivers,
 * linked to the specific driver, customer, and either a booked trip (`bookingId`)
 * or a direct call record (`callId`).
 */
export const driverReviews = pgTable(
  "driver_reviews",
  {
    id: serial("id").primaryKey(),
    driverId: integer("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "cascade" }),
    source: reviewSourceEnum("source").notNull(),
    bookingId: uuid("booking_id").references(() => bookings.id, {
      onDelete: "cascade",
    }),
    callId: uuid("call_id").references(() => driverCalls.id, {
      onDelete: "set null",
    }),
    customerMobile: varchar("customer_mobile", { length: 15 }).notNull(),
    customerName: varchar("customer_name", { length: 120 }),
    deviceId: varchar("device_id", { length: 64 }),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "driver_reviews_rating_check",
      sql`${table.rating} >= 1 and ${table.rating} <= 5`,
    ),
    // At most one review per booked trip (subsequent submissions update it).
    uniqueIndex("driver_reviews_booking_unique_idx")
      .on(table.bookingId)
      .where(sql`${table.bookingId} is not null`),
    // At most one review per call record.
    uniqueIndex("driver_reviews_call_unique_idx")
      .on(table.callId)
      .where(sql`${table.callId} is not null`),
    index("driver_reviews_driver_created_idx").on(
      table.driverId,
      table.createdAt,
    ),
    index("driver_reviews_driver_customer_idx").on(
      table.driverId,
      table.customerMobile,
      table.source,
    ),
  ],
);

export const townsRelations = relations(towns, ({ many }) => ({
  listings: many(directoryListings),
  drivers: many(drivers),
  bookings: many(bookings),
}));

export const directoryListingsRelations = relations(
  directoryListings,
  ({ one }) => ({
    town: one(towns, {
      fields: [directoryListings.townId],
      references: [towns.id],
    }),
  }),
);

export const driversRelations = relations(drivers, ({ one, many }) => ({
  town: one(towns, {
    fields: [drivers.townId],
    references: [towns.id],
  }),
  bookings: many(bookings),
  calls: many(driverCalls),
  reviews: many(driverReviews),
}));

export const bookingsRelations = relations(bookings, ({ one }) => ({
  town: one(towns, {
    fields: [bookings.townId],
    references: [towns.id],
  }),
  driver: one(drivers, {
    fields: [bookings.driverId],
    references: [drivers.id],
  }),
  review: one(driverReviews, {
    fields: [bookings.id],
    references: [driverReviews.bookingId],
  }),
}));

export const driverCallsRelations = relations(driverCalls, ({ one }) => ({
  driver: one(drivers, {
    fields: [driverCalls.driverId],
    references: [drivers.id],
  }),
  review: one(driverReviews, {
    fields: [driverCalls.id],
    references: [driverReviews.callId],
  }),
}));

export const driverReviewsRelations = relations(driverReviews, ({ one }) => ({
  driver: one(drivers, {
    fields: [driverReviews.driverId],
    references: [drivers.id],
  }),
  booking: one(bookings, {
    fields: [driverReviews.bookingId],
    references: [bookings.id],
  }),
  call: one(driverCalls, {
    fields: [driverReviews.callId],
    references: [driverCalls.id],
  }),
}));

export type VehicleCategory = (typeof vehicleCategoryEnum.enumValues)[number];
export type DirectoryCategory = (typeof directoryCategoryEnum.enumValues)[number];
export type BookingStatus = (typeof bookingStatusEnum.enumValues)[number];
export type ReviewSource = (typeof reviewSourceEnum.enumValues)[number];
export type Town = typeof towns.$inferSelect;
export type NewTown = typeof towns.$inferInsert;
export type DirectoryListing = typeof directoryListings.$inferSelect;
export type NewDirectoryListing = typeof directoryListings.$inferInsert;
export type Driver = typeof drivers.$inferSelect;
export type NewDriver = typeof drivers.$inferInsert;
export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;
export type DriverCall = typeof driverCalls.$inferSelect;
export type NewDriverCall = typeof driverCalls.$inferInsert;
export type DriverReview = typeof driverReviews.$inferSelect;
export type NewDriverReview = typeof driverReviews.$inferInsert;
export type Admin = typeof admins.$inferSelect;
