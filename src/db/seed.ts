import "server-only";

import { count, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import { admins, directoryListings, drivers, towns } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { normalizeMobile } from "@/lib/validation";

/**
 * Idempotent bootstrap that runs once per server process:
 *  - ensures all enums, tables, columns, and indexes exist
 *  - migrates directory_category ('emergency') and directory_listings.is_global
 *  - ensures initial admin account exists (9961895075 / nandistartech@gmail.com)
 *  - ensures starter towns (Nandi Bazar, Moodadi, Thikkodi, Payyoli) — excluding Meladi
 *  - seeds Global items (Govt Offices, Schools, Emergency Numbers, Hospitals, Hotels)
 *    and Town-specific items (Shops & Nattu Vandi drivers)
 */
let seedPromise: Promise<void> | null = null;

export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null; // allow a retry on the next request
      throw err;
    });
  }
  return seedPromise;
}

async function ensureSchema() {
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE public.vehicle_category AS ENUM ('auto', 'car', 'traveller', 'bus', 'goods');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `);
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE public.directory_category AS ENUM ('government', 'school', 'emergency', 'hospital', 'shop', 'hotel', 'service');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `);
  await db.execute(sql`
    ALTER TYPE public.directory_category ADD VALUE IF NOT EXISTS 'emergency';
  `);
  await db.execute(sql`
    ALTER TYPE public.directory_category ADD VALUE IF NOT EXISTS 'service';
  `);
  await db.execute(sql`
    ALTER TYPE public.directory_category ADD VALUE IF NOT EXISTS 'vehicles';
  `);
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE public.booking_status AS ENUM ('open', 'locked', 'completed', 'cancelled');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `);
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE public.review_source AS ENUM ('booking', 'call');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.towns (
      id serial PRIMARY KEY,
      name varchar(120) NOT NULL,
      name_ml varchar(120) NOT NULL,
      slug varchar(120) NOT NULL UNIQUE,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.directory_listings (
      id serial PRIMARY KEY,
      town_id integer REFERENCES public.towns(id) ON DELETE CASCADE,
      is_global boolean NOT NULL DEFAULT false,
      category public.directory_category NOT NULL,
      name varchar(180) NOT NULL,
      address text NOT NULL,
      phone varchar(24) NOT NULL,
      notes text,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await db.execute(
    sql`ALTER TABLE public.directory_listings ALTER COLUMN town_id DROP NOT NULL;`,
  );
  await db.execute(
    sql`ALTER TABLE public.directory_listings ADD COLUMN IF NOT EXISTS is_global boolean NOT NULL DEFAULT false;`,
  );
  await db.execute(
    sql`ALTER TABLE public.directory_listings ADD COLUMN IF NOT EXISTS service_type varchar(64);`,
  );
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS directory_town_cat_active_idx
      ON public.directory_listings (town_id, category, is_active);
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS directory_cat_active_idx
      ON public.directory_listings (category, is_active);
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS directory_global_cat_active_idx
      ON public.directory_listings (is_global, category, is_active);
  `);

  // Normalize existing rows: 6 categories (including Services) are always Global/Common across all towns
  await db.execute(sql`
    UPDATE public.directory_listings
       SET is_global = true
     WHERE category IN ('government', 'school', 'emergency', 'hospital', 'hotel', 'service')
       AND is_global = false;
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.admins (
      id serial PRIMARY KEY,
      username varchar(64) NOT NULL UNIQUE,
      password_hash text NOT NULL,
      recovery_mobile varchar(15),
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await db.execute(
    sql`ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS recovery_mobile varchar(15);`,
  );

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.admin_sessions (
      token_hash varchar(64) PRIMARY KEY,
      admin_id integer NOT NULL REFERENCES public.admins(id) ON DELETE CASCADE,
      credential_fingerprint varchar(64) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      revoked_at timestamptz
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.drivers (
      id serial PRIMARY KEY,
      name varchar(120) NOT NULL,
      mobile varchar(15) NOT NULL UNIQUE,
      password_hash text NOT NULL,
      vehicle_category public.vehicle_category NOT NULL,
      vehicle_number varchar(32) NOT NULL,
      vehicle_notes text,
      town_id integer REFERENCES public.towns(id) ON DELETE SET NULL,
      is_active boolean NOT NULL DEFAULT true,
      session_version integer NOT NULL DEFAULT 1,
      average_rating double precision NOT NULL DEFAULT 0,
      review_count integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await db.execute(
    sql`ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS town_id integer REFERENCES public.towns(id) ON DELETE SET NULL;`,
  );
  await db.execute(
    sql`ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS average_rating double precision NOT NULL DEFAULT 0;`,
  );
  await db.execute(
    sql`ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS review_count integer NOT NULL DEFAULT 0;`,
  );

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.bookings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      category public.vehicle_category NOT NULL,
      town_id integer REFERENCES public.towns(id) ON DELETE SET NULL,
      pickup_location text NOT NULL,
      drop_location text NOT NULL,
      is_now boolean NOT NULL DEFAULT true,
      scheduled_at timestamptz,
      notes text,
      customer_mobile varchar(15) NOT NULL,
      customer_name varchar(120),
      status public.booking_status NOT NULL DEFAULT 'open',
      driver_id integer REFERENCES public.drivers(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      locked_at timestamptz,
      completed_at timestamptz,
      cancelled_at timestamptz
    );
  `);
  await db.execute(
    sql`ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS town_id integer REFERENCES public.towns(id) ON DELETE SET NULL;`,
  );
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_active_per_driver_idx
      ON public.bookings (driver_id)
      WHERE status = 'locked' AND driver_id IS NOT NULL;
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.driver_calls (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      driver_id integer NOT NULL REFERENCES public.drivers(id) ON DELETE CASCADE,
      customer_mobile varchar(15),
      customer_name varchar(120),
      device_id varchar(64),
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.driver_reviews (
      id serial PRIMARY KEY,
      driver_id integer NOT NULL REFERENCES public.drivers(id) ON DELETE CASCADE,
      source public.review_source NOT NULL,
      booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
      call_id uuid REFERENCES public.driver_calls(id) ON DELETE SET NULL,
      customer_mobile varchar(15) NOT NULL,
      customer_name varchar(120),
      device_id varchar(64),
      rating integer NOT NULL CONSTRAINT driver_reviews_rating_check CHECK (rating >= 1 AND rating <= 5),
      comment text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS driver_reviews_booking_unique_idx
      ON public.driver_reviews (booking_id) WHERE booking_id IS NOT NULL;
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS driver_reviews_call_unique_idx
      ON public.driver_reviews (call_id) WHERE call_id IS NOT NULL;
  `);
}

async function runSeed() {
  await ensureSchema();

  const username = process.env.ADMIN_USERNAME?.trim() || "9961895075";
  const password = process.env.ADMIN_PASSWORD || "nandistartech@gmail.com";
  const recoveryMobile = normalizeMobile(
    process.env.ADMIN_RECOVERY_MOBILE || "9961895075",
  );

  // Only create the initial admin when no admin row exists yet so credentials
  // updated persistently from Admin Settings are never overwritten on restart.
  const [{ value: adminCount }] = await db
    .select({ value: count() })
    .from(admins);

  if (adminCount === 0) {
    await db
      .insert(admins)
      .values({
        username,
        passwordHash: await hashPassword(password),
        recoveryMobile,
      })
      .onConflictDoNothing();
    console.log(`[seed] created initial admin account "${username}"`);
  }

  // Ensure Meladi is removed if ever present (Payyoli & Meladi refer to the same town)
  await db
    .delete(towns)
    .where(sql`lower(${towns.slug}) = 'meladi' or lower(${towns.name}) = 'meladi'`);

  // Seed default towns / villages when the towns table is empty
  const [{ value: townCount }] = await db
    .select({ value: count() })
    .from(towns);

  if (townCount === 0) {
    await db
      .insert(towns)
      .values([
        { name: "Nandi Bazar", nameMl: "നന്തി ബസാർ", slug: "nandi-bazar" },
        { name: "Moodadi", nameMl: "മൂടാടി", slug: "moodadi" },
        { name: "Thikkodi", nameMl: "തിക്കോടി", slug: "thikkodi" },
        { name: "Payyoli", nameMl: "പയ്യോളി", slug: "payyoli" },
      ])
      .onConflictDoNothing();
  }

  const allTowns = await db.select().from(towns);
  const bySlug = new Map(allTowns.map((t) => [t.slug, t.id]));
  const nandiId = bySlug.get("nandi-bazar");
  const moodadiId = bySlug.get("moodadi");
  const thikkodiId = bySlug.get("thikkodi");
  const payyoliId = bySlug.get("payyoli");

  // Link any existing drivers without a town to Nandi Bazar
  if (nandiId) {
    await db
      .update(drivers)
      .set({ townId: nandiId })
      .where(isNull(drivers.townId));
  }

  // Seed initial community directory listings if empty
  const [{ value: listingCount }] = await db
    .select({ value: count() })
    .from(directoryListings);

  if (listingCount === 0 && nandiId && moodadiId && thikkodiId && payyoliId) {
    await db.insert(directoryListings).values([
      // ---------- GLOBAL / COMMON ACROSS ALL TOWNS (isGlobal = true) ----------
      // Emergency Numbers
      {
        townId: null,
        isGlobal: true,
        category: "emergency",
        name: "Kerala Police Emergency (ERSS)",
        address: "24x7 Police Control Room",
        phone: "112",
        notes: "Emergency Response Support System",
      },
      {
        townId: null,
        isGlobal: true,
        category: "emergency",
        name: "Ambulance Service (108)",
        address: "24x7 Emergency Medical Ambulance",
        phone: "108",
        notes: "Free Emergency Ambulance",
      },
      {
        townId: null,
        isGlobal: true,
        category: "emergency",
        name: "Fire & Rescue Station (Koyilandy / Payyoli)",
        address: "NH-66 Fire & Rescue",
        phone: "101",
        notes: "24x7 Fire & Rescue Helpline",
      },
      {
        townId: null,
        isGlobal: true,
        category: "emergency",
        name: "KSEB Electricity Fault / Helpline",
        address: "KSEB Section Control",
        phone: "1912",
        notes: "Power outage & live wire emergency",
      },
      {
        townId: null,
        isGlobal: true,
        category: "emergency",
        name: "Women Helpline (Vanitha Cell)",
        address: "24x7 Women & Child Safety",
        phone: "1091",
        notes: "Toll-free Helpline",
      },

      // Government Offices (Global)
      {
        townId: null,
        isGlobal: true,
        category: "government",
        name: "Moodadi Grama Panchayat Office",
        address: "Nandi Bazar, NH-66, Kozhikode",
        phone: "04962690220",
        notes: "Mon–Sat · 10:00 AM – 5:00 PM",
      },
      {
        townId: null,
        isGlobal: true,
        category: "government",
        name: "Moodadi Village Office",
        address: "Moodadi Centre, Koyilandy Taluk",
        phone: "04962690310",
        notes: "Revenue & Village Services",
      },
      {
        townId: null,
        isGlobal: true,
        category: "government",
        name: "Thikkodi Grama Panchayat & Krishi Bhavan",
        address: "Thikkodi Town, NH-66",
        phone: "04962602240",
        notes: "Panchayat, Akshaya & Krishi Bhavan",
      },
      {
        townId: null,
        isGlobal: true,
        category: "government",
        name: "Payyoli Municipality & Police Station",
        address: "Payyoli Town, Kozhikode",
        phone: "04962602044",
        notes: "Municipal Office & Emergency Desk",
      },

      // Schools (Global)
      {
        townId: null,
        isGlobal: true,
        category: "school",
        name: "Nandi Bazar LP School",
        address: "Near Nandi Railway Gate, Nandi Bazar",
        phone: "04962690415",
        notes: "Lower Primary School",
      },
      {
        townId: null,
        isGlobal: true,
        category: "school",
        name: "VHSS Moodadi",
        address: "Moodadi Post, Kozhikode",
        phone: "04962690550",
        notes: "High School & Vocational Higher Secondary",
      },
      {
        townId: null,
        isGlobal: true,
        category: "school",
        name: "GVHSS Thikkodi",
        address: "Thikkodi Bazar Road",
        phone: "04962602315",
        notes: "Govt Vocational Higher Secondary School",
      },
      {
        townId: null,
        isGlobal: true,
        category: "school",
        name: "GHSS Payyoli",
        address: "School Road, Payyoli",
        phone: "04962602480",
        notes: "Govt Higher Secondary School",
      },

      // Hospitals (Global)
      {
        townId: null,
        isGlobal: true,
        category: "hospital",
        name: "Nandi Co-operative Clinic & Lab",
        address: "Main Road, Nandi Bazar",
        phone: "04962691122",
        notes: "OPD & Blood Testing · 8:00 AM – 8:00 PM",
      },
      {
        townId: null,
        isGlobal: true,
        category: "hospital",
        name: "Family Health Centre Moodadi",
        address: "Near Panchayat Bus Stop, Moodadi",
        phone: "04962690888",
        notes: "Primary Health Centre · Govt Hospital",
      },
      {
        townId: null,
        isGlobal: true,
        category: "hospital",
        name: "Thikkodi Primary Health Centre",
        address: "Near Railway Station, Thikkodi",
        phone: "04962602108",
        notes: "OPD & Emergency First Aid",
      },
      {
        townId: null,
        isGlobal: true,
        category: "hospital",
        name: "Payyoli Taluk Co-operative Hospital",
        address: "Main Road, Payyoli",
        phone: "04962602777",
        notes: "24x7 Casualty & Pharmacy",
      },

      // Hotels (Global)
      {
        townId: null,
        isGlobal: true,
        category: "hotel",
        name: "Sagar Family Restaurant & Tea Stall",
        address: "NH-66 Bus Stop, Nandi Bazar",
        phone: "9846100102",
        notes: "Breakfast, Meals & Evening Snacks",
      },
      {
        townId: null,
        isGlobal: true,
        category: "hotel",
        name: "Kadaloram Hotel & Coolbar",
        address: "Moodadi Beach Road",
        phone: "9846200202",
        notes: "Seafood & Malabar Meals",
      },
      {
        townId: null,
        isGlobal: true,
        category: "hotel",
        name: "Drive-In Coastal Kitchen",
        address: "Thikkodi Drive-In Beach Junction",
        phone: "9846300302",
        notes: "Dine-in & Takeaway",
      },
      {
        townId: null,
        isGlobal: true,
        category: "hotel",
        name: "Grand Malabar Hotel",
        address: "NH-66 Junction, Payyoli",
        phone: "9846400402",
        notes: "Family Restaurant · Biryani & Meals",
      },

      // ---------- TOWN-SPECIFIC SHOPS (isGlobal = false, linked to townId) ----------
      {
        townId: nandiId,
        isGlobal: false,
        category: "shop",
        name: "Malabar Provision & Super Store",
        address: "Nandi Bazar Junction",
        phone: "9846100101",
        notes: "Groceries & daily essentials · Home delivery",
      },
      {
        townId: moodadiId,
        isGlobal: false,
        category: "shop",
        name: "Kairali Medicals & Hardware",
        address: "Moodadi Bazar",
        phone: "9846200201",
        notes: "Pharmacy & Hardware",
      },
      {
        townId: thikkodiId,
        isGlobal: false,
        category: "shop",
        name: "Thikkodi Co-op Consumer Store",
        address: "Thikkodi Town Centre",
        phone: "9846300301",
        notes: "Stationery, Provisions & Bakery",
      },
      {
        townId: payyoliId,
        isGlobal: false,
        category: "shop",
        name: "Payyoli Town Hypermarket",
        address: "Bus Stand Complex, Payyoli",
        phone: "9846400401",
        notes: "Groceries, Vegetables & Household",
      },
    ]);
    console.log("[seed] inserted global & town-specific directory listings");
  } else {
    // Ensure Emergency Numbers exist even on already-seeded DBs
    const [{ value: emergencyCount }] = await db
      .select({ value: count() })
      .from(directoryListings)
      .where(eq(directoryListings.category, "emergency"));

    if (emergencyCount === 0) {
      await db.insert(directoryListings).values([
        {
          townId: null,
          isGlobal: true,
          category: "emergency",
          name: "Kerala Police Emergency (ERSS)",
          address: "24x7 Police Control Room",
          phone: "112",
          notes: "Emergency Response Support System",
        },
        {
          townId: null,
          isGlobal: true,
          category: "emergency",
          name: "Ambulance Service (108)",
          address: "24x7 Emergency Medical Ambulance",
          phone: "108",
          notes: "Free Emergency Ambulance",
        },
        {
          townId: null,
          isGlobal: true,
          category: "emergency",
          name: "Fire & Rescue Station (Koyilandy / Payyoli)",
          address: "NH-66 Fire & Rescue",
          phone: "101",
          notes: "24x7 Fire & Rescue Helpline",
        },
        {
          townId: null,
          isGlobal: true,
          category: "emergency",
          name: "KSEB Electricity Fault / Helpline",
          address: "KSEB Section Control",
          phone: "1912",
          notes: "Power outage & live wire emergency",
        },
        {
          townId: null,
          isGlobal: true,
          category: "emergency",
          name: "Women Helpline (Vanitha Cell)",
          address: "24x7 Women & Child Safety",
          phone: "1091",
          notes: "Toll-free Helpline",
        },
      ]);
      console.log("[seed] inserted global emergency numbers");
    }
  }

  // Seed starter Services (Global across all towns) if none exist yet
  const [{ value: serviceCount }] = await db
    .select({ value: count() })
    .from(directoryListings)
    .where(eq(directoryListings.category, "service"));

  if (serviceCount === 0) {
    await db.insert(directoryListings).values([
      {
        townId: null,
        isGlobal: true,
        category: "service",
        serviceType: "workshop",
        name: "Nandi Auto & Car Care Workshop",
        address: "NH-66 Bypass Road, Nandi Bazar",
        phone: "9846500101",
        notes: "Two-wheeler, Auto & Car mechanical repair · Breakdown support",
      },
      {
        townId: null,
        isGlobal: true,
        category: "service",
        serviceType: "ac",
        name: "CoolTech AC Service & Gas Filling",
        address: "Payyoli – Moodadi Main Road",
        phone: "9846500102",
        notes: "Split & Window AC installation, cleaning & gas refilling",
      },
      {
        townId: null,
        isGlobal: true,
        category: "service",
        serviceType: "fridge_washing_machine",
        name: "Malabar Home Appliance Care",
        address: "Thikkodi Town Centre",
        phone: "9846500103",
        notes: "Fridge, Front/Top-load Washing Machine & Inverter repair at home",
      },
      {
        townId: null,
        isGlobal: true,
        category: "service",
        serviceType: "dish",
        name: "Starlink Dish, DTH & Cable TV Service",
        address: "Nandi Bazar Junction",
        phone: "9846500104",
        notes: "Sun Direct, Airtel, Tata Play, Asianet Cable alignment & recharge",
      },
      {
        townId: null,
        isGlobal: true,
        category: "service",
        serviceType: "cctv",
        name: "SecureEye CCTV & Security Systems",
        address: "Moodadi – Payyoli Road",
        phone: "9846500105",
        notes: "HD/IP CCTV camera installation, DVR setup & maintenance",
      },
    ]);
    console.log("[seed] inserted global community service providers");
  }

  if (process.env.SEED_DEMO_DATA === "false") return;

  const [{ value: driverCount }] = await db
    .select({ value: count() })
    .from(drivers);

  if (driverCount === 0) {
    const passwordHash = await hashPassword("driver123");
    await db
      .insert(drivers)
      .values([
        {
          name: "Rajesh Kumar",
          mobile: "9846000001",
          passwordHash,
          vehicleCategory: "auto",
          vehicleNumber: "KL-07-AB-1234",
          vehicleNotes: "3-seater auto · Day & night service",
          townId: nandiId ?? null,
        },
        {
          name: "Biju Nair",
          mobile: "9846000006",
          passwordHash,
          vehicleCategory: "auto",
          vehicleNumber: "KL-07-AK-2222",
          vehicleNotes: "3-seater auto · Hospital trips available",
          townId: nandiId ?? null,
        },
        {
          name: "Suresh Babu",
          mobile: "9846000002",
          passwordHash,
          vehicleCategory: "car",
          vehicleNumber: "KL-07-CD-5678",
          vehicleNotes: "Swift Dzire · 4+1 seats · AC · Airport drops",
          townId: nandiId ?? null,
        },
        {
          name: "Anil Joseph",
          mobile: "9846000003",
          passwordHash,
          vehicleCategory: "traveller",
          vehicleNumber: "KL-07-EF-9012",
          vehicleNotes: "Force Traveller · 17 seats · AC · Outstation trips",
          townId: nandiId ?? null,
        },
        {
          name: "Mathew Thomas",
          mobile: "9846000004",
          passwordHash,
          vehicleCategory: "bus",
          vehicleNumber: "KL-07-GH-3456",
          vehicleNotes: "35-seater tourist bus · AC · Push-back seats",
          townId: nandiId ?? null,
        },
        {
          name: "Shaji Varghese",
          mobile: "9846000005",
          passwordHash,
          vehicleCategory: "goods",
          vehicleNumber: "KL-07-IJ-7890",
          vehicleNotes: "Tata Ace · 750 kg · House shifting & building materials",
          townId: nandiId ?? null,
        },
      ])
      .onConflictDoNothing();
    console.log("[seed] inserted demo drivers (password: driver123)");
  }
}
