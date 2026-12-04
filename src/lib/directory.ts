import type { DirectoryCategory } from "@/db/schema";

export type DirectoryScope = "global" | "town";

export type DirectoryCategoryMeta = {
  slug: DirectoryCategory;
  name: string;
  malayalam: string;
  emoji: string;
  scope: DirectoryScope;
  badgeClass: string;
};

/**
 * 6 Global / Common categories (shared across ALL towns & villages):
 *   government, school, emergency, hospital, hotel, service
 * 1 Town-specific directory category:
 *   shop (alongside Vehicles / നാട്ടുവണ്ടി)
 */
export const DIRECTORY_CATEGORIES: DirectoryCategoryMeta[] = [
  {
    slug: "government",
    name: "Government Offices",
    malayalam: "സർക്കാർ ഓഫീസ്",
    emoji: "🏛️",
    scope: "global",
    badgeClass: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  },
  {
    slug: "school",
    name: "Schools",
    malayalam: "സ്കൂൾ",
    emoji: "🏫",
    scope: "global",
    badgeClass: "bg-amber-100 text-amber-800 ring-amber-200",
  },
  {
    slug: "emergency",
    name: "Emergency Numbers",
    malayalam: "അത്യാഹിത നമ്പർ",
    emoji: "🚨",
    scope: "global",
    badgeClass: "bg-red-100 text-red-800 ring-red-200",
  },
  {
    slug: "hospital",
    name: "Hospitals",
    malayalam: "ആശുപത്രി",
    emoji: "🏥",
    scope: "global",
    badgeClass: "bg-rose-100 text-rose-800 ring-rose-200",
  },
  {
    slug: "hotel",
    name: "Hotels",
    malayalam: "ഹോട്ടൽ",
    emoji: "🍽️",
    scope: "global",
    badgeClass: "bg-orange-100 text-orange-800 ring-orange-200",
  },
  {
    slug: "service",
    name: "Services",
    malayalam: "സർവീസുകൾ",
    emoji: "🛠️",
    scope: "global",
    badgeClass: "bg-violet-100 text-violet-800 ring-violet-200",
  },
  {
    slug: "shop",
    name: "Shops",
    malayalam: "കടകൾ",
    emoji: "🏪",
    scope: "town",
    badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  },
];

export const GLOBAL_DIRECTORY_CATEGORIES: DirectoryCategory[] = [
  "government",
  "school",
  "emergency",
  "hospital",
  "hotel",
  "service",
];

export function isGlobalDirectoryCategory(category: DirectoryCategory): boolean {
  return GLOBAL_DIRECTORY_CATEGORIES.includes(category);
}

export const DIRECTORY_CATEGORY_SLUGS = DIRECTORY_CATEGORIES.map(
  (c) => c.slug,
) as [DirectoryCategory, ...DirectoryCategory[]];

export function getDirectoryCategory(slug: string): DirectoryCategoryMeta | undefined {
  return DIRECTORY_CATEGORIES.find((c) => c.slug === slug);
}

/* ------------------------------ Service Types ----------------------------- */

export type ServiceTypeMeta = {
  slug: string;
  name: string;
  malayalam: string;
  emoji: string;
  badgeClass: string;
};

export const SERVICE_TYPES: ServiceTypeMeta[] = [
  {
    slug: "workshop",
    name: "Workshop / Automobile Repair",
    malayalam: "വർക്ക്‌ഷോപ്പ്",
    emoji: "🔧",
    badgeClass: "bg-slate-100 text-slate-800 ring-slate-200",
  },
  {
    slug: "ac",
    name: "AC Service & Repair",
    malayalam: "എസി സർവീസ്",
    emoji: "❄️",
    badgeClass: "bg-sky-100 text-sky-800 ring-sky-200",
  },
  {
    slug: "fridge_washing_machine",
    name: "Fridge & Washing Machine Repair",
    malayalam: "ഫ്രിഡ്ജ് & വാഷിംഗ് മെഷീൻ റിപ്പയർ",
    emoji: "🧺",
    badgeClass: "bg-cyan-100 text-cyan-800 ring-cyan-200",
  },
  {
    slug: "dish",
    name: "Dish / DTH / Cable TV Service",
    malayalam: "ഡിഷ് സർവീസ്",
    emoji: "📡",
    badgeClass: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  },
  {
    slug: "cctv",
    name: "CCTV Installation & Service",
    malayalam: "സിസിടിവി സർവീസ്",
    emoji: "📹",
    badgeClass: "bg-purple-100 text-purple-800 ring-purple-200",
  },
  {
    slug: "other",
    name: "Other Local Services",
    malayalam: "മറ്റു സർവീസുകൾ",
    emoji: "🛠️",
    badgeClass: "bg-violet-100 text-violet-800 ring-violet-200",
  },
];

export const SERVICE_TYPE_SLUGS = SERVICE_TYPES.map((s) => s.slug) as [
  string,
  ...string[],
];

export function getServiceType(slug: string | null | undefined): ServiceTypeMeta | undefined {
  if (!slug) return undefined;
  return SERVICE_TYPES.find((s) => s.slug === slug);
}

/* --------------------------- Directory Sections --------------------------- */

export type DirectorySectionSlug =
  | "shops"
  | "services"
  | "emergency"
  | "hospitals"
  | "government"
  | "schools"
  | "hotels";

export type DirectorySectionMeta = {
  slug: DirectorySectionSlug;
  href: string;
  title: string;
  shortTitle: string;
  malayalam: string;
  shortMl: string;
  subtitle: string;
  emoji: string;
  gradient: string;
  scope: DirectoryScope;
  categories: DirectoryCategory[];
};

export const DIRECTORY_SECTIONS: DirectorySectionMeta[] = [
  {
    slug: "shops",
    href: "/directory/shops",
    title: "Shops & Stores",
    shortTitle: "Shops",
    malayalam: "കടകൾ & വ്യാപാരങ്ങൾ",
    shortMl: "കടകൾ & വ്യാപാരങ്ങൾ",
    subtitle: "Supermarkets, Medicals, Hardware & Local Stores",
    emoji: "🏪",
    gradient: "from-emerald-500 to-teal-700",
    scope: "town",
    categories: ["shop"],
  },
  {
    slug: "emergency",
    href: "/directory/emergency",
    title: "Emergency Numbers",
    shortTitle: "Emergency",
    malayalam: "അത്യാഹിത നമ്പർ",
    shortMl: "അത്യാഹിതം",
    subtitle: "Police, Fire Force, Ambulance, KSEB & Disaster Help",
    emoji: "🚨",
    gradient: "from-red-500 to-rose-700",
    scope: "global",
    categories: ["emergency"],
  },
  {
    slug: "hospitals",
    href: "/directory/hospitals",
    title: "Hospitals",
    shortTitle: "Hospitals",
    malayalam: "ആശുപത്രി",
    shortMl: "ആശുപത്രി",
    subtitle: "Govt Hospitals, Clinics, Labs & 24x7 Care",
    emoji: "🏥",
    gradient: "from-rose-500 to-pink-700",
    scope: "global",
    categories: ["hospital"],
  },
  {
    slug: "services",
    href: "/services",
    title: "Services",
    shortTitle: "Services",
    malayalam: "സർവീസുകൾ",
    shortMl: "സർവീസുകൾ",
    subtitle: "Workshop, AC, Fridge/Washing Machine, Dish & CCTV",
    emoji: "🛠️",
    gradient: "from-violet-500 to-purple-700",
    scope: "global",
    categories: ["service"],
  },
  {
    slug: "government",
    href: "/directory/government",
    title: "Government Offices",
    shortTitle: "Govt Offices",
    malayalam: "സർക്കാർ ഓഫീസ്",
    shortMl: "സർക്കാർ",
    subtitle: "Panchayat, Village Office, Akshaya, Municipality",
    emoji: "🏛️",
    gradient: "from-indigo-500 to-blue-700",
    scope: "global",
    categories: ["government"],
  },
  {
    slug: "schools",
    href: "/directory/schools",
    title: "Schools",
    shortTitle: "Schools",
    malayalam: "സ്കൂൾ",
    shortMl: "സ്കൂൾ",
    subtitle: "LP, UP, High School, VHSS & Educational Hubs",
    emoji: "🏫",
    gradient: "from-amber-500 to-orange-600",
    scope: "global",
    categories: ["school"],
  },
  {
    slug: "hotels",
    href: "/directory/hotels",
    title: "Hotels & Restaurants",
    shortTitle: "Hotels",
    malayalam: "ഹോട്ടൽ",
    shortMl: "ഹോട്ടൽ",
    subtitle: "Family Restaurants, Bakeries & Tea Stalls",
    emoji: "🍽️",
    gradient: "from-orange-500 to-amber-700",
    scope: "global",
    categories: ["hotel"],
  },
];

export const TOWN_DIRECTORY_SECTIONS = DIRECTORY_SECTIONS.filter(
  (s) => s.scope === "town",
);

export const GLOBAL_DIRECTORY_SECTIONS = DIRECTORY_SECTIONS.filter(
  (s) => s.scope === "global",
);

export function getDirectorySection(
  slug: string,
): DirectorySectionMeta | undefined {
  return DIRECTORY_SECTIONS.find((s) => s.slug === slug);
}
