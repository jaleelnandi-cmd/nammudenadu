import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const bulletinItems = pgTable("bulletin_items", {
  id: serial("id").primaryKey(),
  section: text("section").notNull(),
  subSectionSlug: text("sub_section_slug"),
  title: text("title").notNull(),
  imageUrl: text("image_url"),
  externalUrl: text("external_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type BulletinItemRow = typeof bulletinItems.$inferSelect;