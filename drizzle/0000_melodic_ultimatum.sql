CREATE TYPE "public"."vehicle_category" AS ENUM('auto', 'car', 'traveller', 'bus', 'goods');--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"token_hash" varchar(64) PRIMARY KEY NOT NULL,
	"admin_id" integer NOT NULL,
	"credential_fingerprint" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "admins" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" varchar(64) NOT NULL,
	"password_hash" text NOT NULL,
	"recovery_mobile" varchar(15),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admins_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "directory_listings" (
	"id" serial PRIMARY KEY NOT NULL,
	"town_id" integer,
	"is_global" boolean DEFAULT false NOT NULL,
	"category" varchar(80) NOT NULL,
	"sub_category" varchar(80),
	"service_type" varchar(64),
	"name" varchar(180) NOT NULL,
	"address" text NOT NULL,
	"phone" varchar(24) NOT NULL,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "directory_sections" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(80) NOT NULL,
	"parent_slug" varchar(80),
	"title" varchar(120) NOT NULL,
	"title_ml" varchar(120) NOT NULL,
	"emoji" varchar(16) DEFAULT '' NOT NULL,
	"is_town_specific" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "directory_sections_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "drivers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"mobile" varchar(15) NOT NULL,
	"password_hash" text DEFAULT '' NOT NULL,
	"vehicle_category" "vehicle_category" NOT NULL,
	"vehicle_number" varchar(32) NOT NULL,
	"vehicle_notes" text,
	"town_id" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"session_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "drivers_mobile_unique" UNIQUE("mobile")
);
--> statement-breakpoint
CREATE TABLE "towns" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"name_ml" varchar(120) NOT NULL,
	"slug" varchar(120) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "towns_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "directory_listings" ADD CONSTRAINT "directory_listings_town_id_towns_id_fk" FOREIGN KEY ("town_id") REFERENCES "public"."towns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_town_id_towns_id_fk" FOREIGN KEY ("town_id") REFERENCES "public"."towns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_sessions_admin_idx" ON "admin_sessions" USING btree ("admin_id");--> statement-breakpoint
CREATE INDEX "admin_sessions_expires_idx" ON "admin_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "directory_town_cat_active_idx" ON "directory_listings" USING btree ("town_id","category","is_active");--> statement-breakpoint
CREATE INDEX "directory_cat_sub_active_idx" ON "directory_listings" USING btree ("category","sub_category","is_active");--> statement-breakpoint
CREATE INDEX "directory_global_cat_active_idx" ON "directory_listings" USING btree ("is_global","category","is_active");--> statement-breakpoint
CREATE INDEX "directory_sections_parent_idx" ON "directory_sections" USING btree ("parent_slug","is_active","sort_order");--> statement-breakpoint
CREATE INDEX "drivers_category_active_idx" ON "drivers" USING btree ("vehicle_category","is_active");--> statement-breakpoint
CREATE INDEX "drivers_town_category_active_idx" ON "drivers" USING btree ("town_id","vehicle_category","is_active");--> statement-breakpoint
CREATE INDEX "towns_active_name_idx" ON "towns" USING btree ("is_active","name");