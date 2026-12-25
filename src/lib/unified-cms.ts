import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  directoryListings,
  directorySections,
  towns,
  type DirectoryListing,
  type DirectorySection,
  type Town,
} from "@/db/schema";

export type UnifiedSubSection = {
  slug: string;
  parentSlug: string;
  title: string;
  titleMl: string;
  emoji: string;
  badgeClass: string;
};

export type UnifiedMainSection = {
  slug: string;
  href: string;
  title: string;
  shortTitle: string;
  titleMl: string;
  shortMl: string;
  subtitle: string;
  emoji: string;
  gradient: string;
  isTownSpecific: boolean;
  sortOrder: number;
};

export type UnifiedCardItem = {
  id: number;
  townId: number | null;
  townName: string;
  townNameMl: string;
  townSlug: string | null;
  isGlobal: boolean;
  category: string;
  subCategory: string;
  serviceType: string | null;
  name: string;
  address: string;
  phone: string;
  notes: string | null;
  sortOrder: number | null;
  createdAt: string;
  updatedAt: string;
};

const DEFAULT_MAIN_SECTIONS: UnifiedMainSection[] = [
  {
    slug: "shop",
    href: "/directory/shops",
    title: "Shops & Stores",
    shortTitle: "Shops",
    titleMl: "കടകൾ & വ്യാപാരങ്ങൾ",
    shortMl: "കടകൾ",
    subtitle: "Bakeries, Garments, Hardware, Stationery & Stores",
    emoji: "",
    gradient: "from-emerald-500 to-teal-700",
    isTownSpecific: true,
    sortOrder: 1,
  },
  {
    slug: "vehicles",
    href: "/directory/vehicles",
    title: "Vehicles",
    shortTitle: "Vehicles",
    titleMl: "വാഹനങ്ങൾ",
    shortMl: "വാഹനങ്ങൾ",
    subtitle: "Auto, Car, Goods, Traveller, Bus & Local Vehicles",
    emoji: "",
    gradient: "from-sky-500 to-cyan-700",
    isTownSpecific: true,
    sortOrder: 2,
  },
  {
    slug: "service",
    href: "/services",
    title: "Services",
    shortTitle: "Services",
    titleMl: "സർവീസുകൾ",
    shortMl: "സർവീസുകൾ",
    subtitle: "Workshop, AC, Fridge/Washing Machine, Dish & CCTV",
    emoji: "️",
    gradient: "from-violet-500 to-purple-700",
    isTownSpecific: false,
    sortOrder: 2,
  },
  {
    slug: "emergency",
    href: "/directory/emergency",
    title: "Emergency Numbers",
    shortTitle: "Emergency",
    titleMl: "അത്യാഹിത നമ്പർ",
    shortMl: "അത്യാഹിതം",
    subtitle: "Police, Fire Force, Ambulance, KSEB & Disaster Help",
    emoji: "",
    gradient: "from-red-500 to-rose-700",
    isTownSpecific: false,
    sortOrder: 3,
  },
  {
    slug: "hospital",
    href: "/directory/hospitals",
    title: "Hospitals",
    shortTitle: "Hospitals",
    titleMl: "ആശുപത്രി",
    shortMl: "ആശുപത്രി",
    subtitle: "Govt Hospitals, Clinics, Labs & 24x7 Care",
    emoji: "",
    gradient: "from-rose-500 to-pink-700",
    isTownSpecific: false,
    sortOrder: 4,
  },
  {
    slug: "government",
    href: "/directory/government",
    title: "Government Offices",
    shortTitle: "Govt Offices",
    titleMl: "സർക്കാർ ഓഫീസ്",
    shortMl: "സർക്കാർ",
    subtitle: "Panchayat, Village Office, Akshaya, Municipality",
    emoji: "️",
    gradient: "from-indigo-500 to-blue-700",
    isTownSpecific: false,
    sortOrder: 5,
  },
  {
    slug: "school",
    href: "/directory/schools",
    title: "Education",
    shortTitle: "Education",
    titleMl: "സ്കൂൾ / വിദ്യാഭ്യാസം",
    shortMl: "സ്കൂൾ / വിദ്യാഭ്യാസം",
    subtitle: "LP, UP, High School, VHSS & Educational Hubs",
    emoji: "",
    gradient: "from-amber-500 to-orange-600",
    isTownSpecific: false,
    sortOrder: 6,
  },
  {
    slug: "hotel",
    href: "/directory/hotels",
    title: "Hotels & Restaurants",
    shortTitle: "Hotels",
    titleMl: "ഹോട്ടൽ",
    shortMl: "ഹോട്ടൽ",
    subtitle: "Family Restaurants, Bakeries & Tea Stalls",
    emoji: "️",
    gradient: "from-orange-500 to-amber-700",
    isTownSpecific: false,
    sortOrder: 7,
  },
];

const DEFAULT_SUB_SECTIONS: UnifiedSubSection[] = [
  {
    slug: "workshop",
    parentSlug: "service",
    title: "Workshop / Automobile Repair",
    titleMl: "വർക്ക്‌ഷോപ്പ്",
    emoji: "",
    badgeClass: "bg-slate-100 text-slate-800 ring-slate-200",
  },
  {
    slug: "ac",
    parentSlug: "service",
    title: "AC Service & Repair",
    titleMl: "എസി സർവീസ്",
    emoji: "️",
    badgeClass: "bg-sky-100 text-sky-800 ring-sky-200",
  },
  {
    slug: "fridge_washing_machine",
    parentSlug: "service",
    title: "Fridge & Washing Machine Repair",
    titleMl: "ഫ്രിഡ്ജ് & വാഷിംഗ് മെഷീൻ റിപ്പയർ",
    emoji: "",
    badgeClass: "bg-cyan-100 text-cyan-800 ring-cyan-200",
  },
  {
    slug: "dish",
    parentSlug: "service",
    title: "Dish / DTH / Cable TV Service",
    titleMl: "ഡിഷ് സർവീസ്",
    emoji: "",
    badgeClass: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  },
  {
    slug: "cctv",
    parentSlug: "service",
    title: "CCTV Installation & Service",
    titleMl: "സിസിടിവി സർവീസ്",
    emoji: "",
    badgeClass: "bg-purple-100 text-purple-800 ring-purple-200",
  },
  {
    slug: "other",
    parentSlug: "service",
    title: "Other Local Services",
    titleMl: "മറ്റു സർവീസുകൾ",
    emoji: "️",
    badgeClass: "bg-violet-100 text-violet-800 ring-violet-200",
  },
  {
    slug: "auto",
    parentSlug: "vehicles",
    title: "Auto Rickshaw",
    titleMl: "ഓട്ടോ",
    emoji: "",
    badgeClass: "bg-amber-100 text-amber-800 ring-amber-200",
  },
  {
    slug: "car",
    parentSlug: "vehicles",
    title: "Car / Taxi",
    titleMl: "കാർ",
    emoji: "",
    badgeClass: "bg-sky-100 text-sky-800 ring-sky-200",
  },
  {
    slug: "goods-vehicle",
    parentSlug: "vehicles",
    title: "Goods Vehicle",
    titleMl: "ഗുഡ്സ് വെഹിക്കിൾ",
    emoji: "",
    badgeClass: "bg-orange-100 text-orange-800 ring-orange-200",
  },
  {
    slug: "bus",
    parentSlug: "vehicles",
    title: "Bus",
    titleMl: "ബസ്",
    emoji: "",
    badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  },
  {
    slug: "traveller",
    parentSlug: "vehicles",
    title: "Traveller & Van",
    titleMl: "ട്രാവലർ / വാൻ",
    emoji: "",
    badgeClass: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  },
];

function normalizeCategorySlug(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (s === "shops") return "shop";
  if (s === "services") return "service";
  if (s === "hospitals") return "hospital";
  if (s === "schools") return "school";
  if (s === "hotels") return "hotel";
  if (s === "places-of-worship") return "places_of_worship";
  if (s === "palliative-care") return "palliative_care";
  return s;
}

export function resolveCardSubCategory(item: {
  subCategory?: string | null;
  serviceType?: string | null;
  notes?: string | null;
  category?: string;
}): string {
  if (item.subCategory && item.subCategory.trim()) {
    return item.subCategory.trim();
  }
  const match = (item.notes ?? "").match(/\[SUB:([^\]]+)\]/i);
  if (match?.[1]?.trim()) {
    return match[1].trim();
  }
  if (item.serviceType && item.serviceType.trim()) {
    return item.serviceType.trim();
  }
  return item.category === "shop" ? "other_shop" : "general";
}

const VEHICLE_CATEGORY_SLUGS = new Set([
  "auto",
  "car",
  "goods",
  "goods-vehicle",
  "traveller",
  "bus",
  "vehicle",
  "taxi",
  "lorry",
  "three-wheeler",
  "two-wheeler",
]);

function isVehicleListing(item: {
  serviceType?: string | null;
  notes?: string | null;
}): boolean {
  const subMatch = (item.notes ?? "").match(/\[SUB:([^\]]+)\]/i);
  const candidate = (subMatch?.[1] || item.serviceType || "").trim().toLowerCase();
  return Boolean(candidate && VEHICLE_CATEGORY_SLUGS.has(candidate));
}

export async function getUnifiedCmsData(categoryInput: string, townId?: number | null) {
  const normalizedSlug = normalizeCategorySlug(categoryInput);

  const [allSections, allListings] = await Promise.all([
    db
      .select()
      .from(directorySections)
      .where(eq(directorySections.isActive, true))
      .orderBy(asc(directorySections.sortOrder), asc(directorySections.id)),
    db
      .select({ listing: directoryListings, town: towns })
      .from(directoryListings)
      .leftJoin(towns, eq(directoryListings.townId, towns.id))
      .where(eq(directoryListings.isActive, true))
      .orderBy(asc(directoryListings.sortOrder), asc(directoryListings.name)),
  ]);

  const dbMainSections: UnifiedMainSection[] = allSections
    .filter((sec: DirectorySection) => !sec.parentSlug)
    .map((sec: DirectorySection) => ({
      slug: sec.slug,
      href: sec.slug === "service" ? "/services" : `/directory/${sec.slug}`,
      title: sec.title,
      shortTitle: sec.title,
      titleMl: sec.titleMl,
      shortMl: sec.titleMl,
      subtitle: `${sec.title} · ${sec.titleMl}`,
      emoji: sec.emoji || "",
      gradient: sec.isTownSpecific
        ? "from-emerald-500 to-teal-700"
        : "from-sky-500 to-blue-700",
      isTownSpecific: Boolean(sec.isTownSpecific),
      sortOrder: sec.sortOrder ?? 100,
    }));

  const mainMap = new Map<string, UnifiedMainSection>();
  for (const def of DEFAULT_MAIN_SECTIONS) {
    mainMap.set(def.slug, def);
  }
  for (const dbSec of dbMainSections) {
    mainMap.set(dbSec.slug, dbSec);
  }

  const mainSection: UnifiedMainSection = mainMap.get(normalizedSlug) ?? {
    slug: normalizedSlug,
    href: `/directory/${normalizedSlug}`,
    title: normalizedSlug
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase()),
    shortTitle: normalizedSlug,
    titleMl: normalizedSlug,
    shortMl: normalizedSlug,
    subtitle: normalizedSlug,
    emoji: "",
    gradient: "from-emerald-500 to-teal-700",
    isTownSpecific: false,
    sortOrder: 999,
  };

  const dbSubSections: UnifiedSubSection[] = allSections
    .filter(
      (sec: DirectorySection) =>
        sec.parentSlug &&
        normalizeCategorySlug(sec.parentSlug) === normalizedSlug,
    )
    .map((sec: DirectorySection) => ({
      slug: sec.slug,
      parentSlug: normalizedSlug,
      title: sec.title,
      titleMl: sec.titleMl,
      emoji: sec.emoji || "️",
      badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200",
    }));

  const fallbackSubs = DEFAULT_SUB_SECTIONS.filter(
    (s) => s.parentSlug === normalizedSlug,
  );

  const subMap = new Map<string, UnifiedSubSection>();
  for (const f of fallbackSubs) {
    subMap.set(f.slug, f);
  }
  for (const d of dbSubSections) {
    subMap.set(d.slug, d);
  }

  const cards: UnifiedCardItem[] = allListings
    .filter((row: { listing: DirectoryListing; town: Town | null }) => {
      const catSlug = normalizeCategorySlug(row.listing.category);
      if (catSlug !== normalizedSlug) return false;
      if (normalizedSlug === "service" && isVehicleListing(row.listing)) return false;
      return true;
    })
    .filter((row: { listing: DirectoryListing; town: Town | null }) => {
      if (!mainSection.isTownSpecific) return true;
      if (!townId) return true;
      return row.listing.isGlobal || row.listing.townId === townId;
    })
    .map((row: { listing: DirectoryListing; town: Town | null }) => ({
      id: row.listing.id,
      townId: row.listing.townId,
      townName: row.town?.name ?? "All Towns",
      townNameMl: row.town?.nameMl ?? "എല്ലാ പ്രദേശങ്ങളും",
      townSlug: row.town?.slug ?? null,
      isGlobal: Boolean(row.listing.isGlobal),
      category: normalizeCategorySlug(row.listing.category),
      subCategory: resolveCardSubCategory(row.listing),
      serviceType: row.listing.serviceType ?? null,
      name: row.listing.name,
      address: row.listing.address,
      phone: row.listing.phone,
      notes: row.listing.notes ?? null,
      sortOrder: row.listing.sortOrder ?? null,
      createdAt:
        row.listing.createdAt instanceof Date
          ? row.listing.createdAt.toISOString()
          : String(row.listing.createdAt),
      updatedAt:
        row.listing.updatedAt instanceof Date
          ? row.listing.updatedAt.toISOString()
          : String(row.listing.updatedAt),
    }));

  for (const card of cards) {
    if (
      card.subCategory &&
      card.subCategory !== "general" &&
      !subMap.has(card.subCategory)
    ) {
      subMap.set(card.subCategory, {
        slug: card.subCategory,
        parentSlug: normalizedSlug,
        title: card.subCategory
          .replace(/[-_]+/g, " ")
          .replace(/\b\w/g, (ch) => ch.toUpperCase()),
        titleMl: card.subCategory,
        emoji: "️",
        badgeClass: "bg-teal-100 text-teal-800 ring-teal-200",
      });
    }
  }

  return {
    mainSection,
    allMainSections: Array.from(mainMap.values()).sort(
      (a, b) => a.sortOrder - b.sortOrder,
    ),
    subSections: Array.from(subMap.values()),
    cards,
  };
}

