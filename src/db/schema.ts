import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Vehicle categories offered by the village transport sub-module ("നാട്ടുവണ്ടി").
 */
export const vehicleCategoryEnum = pgEnum("vehicle_category", [
  "auto",
  "car",
  "traveller",
  "bus",
  "goods",
]);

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
 * Custom / Dynamic Main Categories & Sub-sections created by Admin
 * - parentSlug is null for Main Cards/Categories (e.g., 'shop', 'hospital', or new ones added by Admin)
 * - parentSlug is set (e.g., 'shop') for Sub-sections (e.g., 'bakery', 'garments', 'hardware', 'stationery')
 */
export const directorySections = pgTable(
  "directory_sections",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 80 }).notNull().unique(),
    parentSlug: varchar("parent_slug", { length: 80 }),
    title: varchar("title", { length: 120 }).notNull(),
    titleMl: varchar("title_ml", { length: 120 }).notNull(),
    emoji: varchar("emoji", { length: 16 }).notNull().default("📌"),
    isTownSpecific: boolean("is_town_specific").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("directory_sections_parent_idx").on(
      table.parentSlug,
      table.isActive,
      table.sortOrder,
    ),
  ],
);

/**
 * Community directory listings:
 * - category: main category slug (e.g. 'shop', 'government', 'school', 'emergency', 'hospital', 'hotel', 'service', or admin-created category)
 * - subCategory: sub-section slug/key (e.g. 'bakery', 'garments', 'hardware', 'stationery', or serviceType)
 */
export const directoryListings = pgTable(
  "directory_listings",
  {
    id: serial("id").primaryKey(),
    townId: integer("town_id").references(() => towns.id, {
      onDelete: "cascade",
    }),
    isGlobal: boolean("is_global").notNull().default(false),
    category: varchar("category", { length: 80 }).notNull(),
    subCategory: varchar("sub_category", { length: 80 }),
    /** Kept for backward compatibility with existing `service` listings */
    serviceType: varchar("service_type", { length: 64 }),
    name: varchar("name", { length: 180 }).notNull(),
    address: text("address").notNull(),
    phone: varchar("phone", { length: 24 }).notNull(),
    notes: text("notes"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order"),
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
    index("directory_cat_sub_active_idx").on(
      table.category,
      table.subCategory,
      table.isActive,
    ),
    index("directory_global_cat_active_idx").on(
      table.isGlobal,
      table.category,
      table.isActive,
    ),
  ],
);

/** Admin accounts */
export const admins = pgTable("admins", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 64 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  recoveryMobile: varchar("recovery_mobile", { length: 15 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Revocable admin sessions */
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
 * Vehicle / Nattu Vandi directory entries managed by Admin
 * (no trip booking or driver portal dependency required).
 */
export const drivers = pgTable(
  "drivers",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    mobile: varchar("mobile", { length: 15 }).notNull().unique(),
    passwordHash: text("password_hash").notNull().default(""),
    vehicleCategory: vehicleCategoryEnum("vehicle_category").notNull(),
    vehicleNumber: varchar("vehicle_number", { length: 32 }).notNull(),
    vehicleNotes: text("vehicle_notes"),
    townId: integer("town_id").references(() => towns.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
    sessionVersion: integer("session_version").notNull().default(1),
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

export const townsRelations = relations(towns, ({ many }) => ({
  listings: many(directoryListings),
  drivers: many(drivers),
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

export const driversRelations = relations(drivers, ({ one }) => ({
  town: one(towns, {
    fields: [drivers.townId],
    references: [towns.id],
  }),
}));

export type VehicleCategory = (typeof vehicleCategoryEnum.enumValues)[number];
export type DirectoryCategory = string;
export type Town = typeof towns.$inferSelect;
export type NewTown = typeof towns.$inferInsert;
export type DirectorySection = typeof directorySections.$inferSelect;
export type NewDirectorySection = typeof directorySections.$inferInsert;
export type DirectoryListing = typeof directoryListings.$inferSelect;
export type NewDirectoryListing = typeof directoryListings.$inferInsert;
export type Driver = typeof drivers.$inferSelect;
export type NewDriver = typeof drivers.$inferInsert;
export type Admin = typeof admins.$inferSelect;
