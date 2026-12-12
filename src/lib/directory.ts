import type { DirectoryCategory, DirectorySection } from "@/db/schema";

export type DirectoryScope = "global" | "town";

export type DirectoryCategoryMeta = {
  slug: DirectoryCategory;
  name: string;
  malayalam: string;
  emoji: string;
  scope: DirectoryScope;
  badgeClass: string;
};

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
    name: "Education",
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
  {
    slug: "representatives",
    name: "Public Representatives",
    malayalam: "ജനപ്രതിനിധികൾ",
    emoji: "🤝",
    scope: "global",
    badgeClass: "bg-sky-100 text-sky-800 ring-sky-200",
  },
  {
    slug: "home_products",
    name: "Home Products",
    malayalam: "വീട്ടിലെ ഉൽപ്പന്നം",
    emoji: "🧺",
    scope: "global",
    badgeClass: "bg-lime-100 text-lime-800 ring-lime-200",
  },
  {
    slug: "institutions_finance",
    name: "Institutions, Banks & Finance",
    malayalam: "പൊതുസ്ഥാപനങ്ങൾ · ബാങ്ക് & ഫിനാൻഷ്യൽ",
    emoji: "🏦",
    scope: "global",
    badgeClass: "bg-cyan-100 text-cyan-800 ring-cyan-200",
  },
  {
    slug: "places_of_worship",
    name: "Places of Worship",
    malayalam: "ആരാധനാലയങ്ങൾ",
    emoji: "🕌",
    scope: "global",
    badgeClass: "bg-amber-100 text-amber-800 ring-amber-200",
  },
  {
    slug: "entertainment",
    name: "Entertainment",
    malayalam: "വിനോദ കേന്ദ്രങ്ങൾ",
    emoji: "🎭",
    scope: "global",
    badgeClass: "bg-purple-100 text-purple-800 ring-purple-200",
  },
  {
    slug: "palliative_care",
    name: "Palliative Care",
    malayalam: "സാന്ത്വന പരിചരണം പാലിയേറ്റീവ്",
    emoji: "🩺",
    scope: "global",
    badgeClass: "bg-rose-100 text-rose-800 ring-rose-200",
  },
];

export const GLOBAL_DIRECTORY_CATEGORIES: DirectoryCategory[] = [
  "government",
  "school",
  "emergency",
  "hospital",
  "hotel",
  "service",
  "representatives",
  "home_products",
  "institutions_finance",
  "places_of_worship",
  "entertainment",
  "palliative_care",
];

export function isGlobalDirectoryCategory(category: DirectoryCategory): boolean {
  return GLOBAL_DIRECTORY_CATEGORIES.includes(category);
}

export const DIRECTORY_CATEGORY_SLUGS = DIRECTORY_CATEGORIES.map(
  (c) => c.slug,
) as [DirectoryCategory, ...DirectoryCategory[]];

export function getDirectoryCategory(
  slug: string,
): DirectoryCategoryMeta | undefined {
  return DIRECTORY_CATEGORIES.find((c) => c.slug === slug);
}

/* ------------------------------ Sub-Sections ------------------------------ */

export type SubCategoryMeta = {
  slug: string;
  parentCategory: string;
  name: string;
  malayalam: string;
  emoji: string;
  badgeClass: string;
};

/** Default sub-sections for Shops (Admin can add/edit more dynamically) */
export const DEFAULT_SHOP_SUB_CATEGORIES: SubCategoryMeta[] = [
  {
    slug: "bakery",
    parentCategory: "shop",
    name: "Bakeries & Coolbars",
    malayalam: "ബേക്കറികൾ",
    emoji: "🥐",
    badgeClass: "bg-amber-100 text-amber-800 ring-amber-200",
  },
  {
    slug: "garments",
    parentCategory: "shop",
    name: "Garments & Textiles",
    malayalam: "ഗാർമെന്റ്സ് & ടെക്സ്റ്റൈൽസ്",
    emoji: "👕",
    badgeClass: "bg-pink-100 text-pink-800 ring-pink-200",
  },
  {
    slug: "hardware",
    parentCategory: "shop",
    name: "Hardware & Electricals",
    malayalam: "ഹാർഡ്‌വെയർ ഷോപ്പുകൾ",
    emoji: "🔩",
    badgeClass: "bg-slate-100 text-slate-800 ring-slate-200",
  },
  {
    slug: "stationery",
    parentCategory: "shop",
    name: "Stationery & Fancy",
    malayalam: "സ്റ്റേഷണറി",
    emoji: "✏️",
    badgeClass: "bg-blue-100 text-blue-800 ring-blue-200",
  },
  {
    slug: "supermarket",
    parentCategory: "shop",
    name: "Supermarkets & Grocery",
    malayalam: "സൂപ്പർമാർക്കറ്റ് & പലചരക്ക്",
    emoji: "🛒",
    badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  },
  {
    slug: "medical",
    parentCategory: "shop",
    name: "Medical Stores",
    malayalam: "മെഡിക്കൽ ഷോപ്പുകൾ",
    emoji: "💊",
    badgeClass: "bg-rose-100 text-rose-800 ring-rose-200",
  },
  {
    slug: "hair_salon_beauty_parlor",
    parentCategory: "shop",
    name: "Hair Salon, Beauty Parlor",
    malayalam: "ഹെയർ സലൂൺ & ബ്യൂട്ടി പാർലർ",
    emoji: "✂️",
    badgeClass: "bg-fuchsia-100 text-fuchsia-800 ring-fuchsia-200",
  },
  {
    slug: "flour_mill",
    parentCategory: "shop",
    name: "Flour Mill",
    malayalam: "ഫ്ലോർ മിൽ",
    emoji: "🌾",
    badgeClass: "bg-yellow-100 text-yellow-800 ring-yellow-200",
  },
  {
    slug: "fish_meat_chicken",
    parentCategory: "shop",
    name: "Fish, Meat, Chicken",
    malayalam: "മീൻ, മാംസം & ചിക്കൻ",
    emoji: "🐟",
    badgeClass: "bg-orange-100 text-orange-800 ring-orange-200",
  },
  {
    slug: "other_shop",
    parentCategory: "shop",
    name: "Other Shops",
    malayalam: "മറ്റു കടകൾ",
    emoji: "🏪",
    badgeClass: "bg-teal-100 text-teal-800 ring-teal-200",
  },
];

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
    emoji: "🧊",
    badgeClass: "bg-cyan-100 text-cyan-800 ring-cyan-200",
  },
  {
    slug: "dish",
    name: "Dish / DTH / Cable TV Service",
    malayalam: "ഡിഷ് സർവീസ്",
    emoji: "📺",
    badgeClass: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  },
  {
    slug: "cctv",
    name: "CCTV Installation & Service",
    malayalam: "സിസിടിവി സർവീസ്",
    emoji: "📷",
    badgeClass: "bg-purple-100 text-purple-800 ring-purple-200",
  },
  {
    slug: "aluminum_steel",
    name: "Aluminum & Steel Worker",
    malayalam: "അലുമിനിയം & സ്റ്റീൽ വർക്ക്",
    emoji: "⚒️",
    badgeClass: "bg-stone-100 text-stone-800 ring-stone-200",
  },
  {
    slug: "coconut_plucking",
    name: "Coconut Plucking",
    malayalam: "തേങ്ങ ഇടൽ",
    emoji: "🌴",
    badgeClass: "bg-lime-100 text-lime-800 ring-lime-200",
  },
  {
    slug: "electrical_plumbing",
    name: "Electrical and Plumbing",
    malayalam: "ഇലക്ട്രിക്കൽ & പ്ലംബിംഗ്",
    emoji: "💡",
    badgeClass: "bg-amber-100 text-amber-800 ring-amber-200",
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

export function getServiceType(
  slug: string | null | undefined,
): ServiceTypeMeta | undefined {
  if (!slug) return undefined;
  return SERVICE_TYPES.find((s) => s.slug === slug);
}

/** Merge built-in sub-sections with custom sub-sections created by Admin */

const EXTRA_BUILT_IN_SUB_CATEGORIES: Record<string, Array<{ slug: string; name: string; malayalam: string; emoji: string; badgeClass?: string }>> = {
  government: [
    { slug: "panchayat_office", name: "Panchayat / Municipality", malayalam: "പഞ്ചായത്ത് / മുൻസിപ്പാലിറ്റി", emoji: "🏛️" },
    { slug: "village_office", name: "Village Office", malayalam: "വില്ലേജ് ഓഫീസ്", emoji: "📄" },
    { slug: "krishi_bhavan", name: "Krishi Bhavan", malayalam: "കൃഷിഭവൻ", emoji: "🌾" },
    { slug: "post_office", name: "Post Office", malayalam: "പോസ്റ്റ് ഓഫീസ്", emoji: "✉️" },
    { slug: "police_fire", name: "Police / Fire / Revenue", malayalam: "പോലീസ് / ഫയർ / റവന്യൂ", emoji: "🛡️" },
    { slug: "other_govt", name: "Other Government Office", malayalam: "മറ്റ് സർക്കാർ ഓഫീസുകൾ", emoji: "🏢" },
  ],
  school: [
    { slug: "lps_ups", name: "LP / UP School", malayalam: "എൽ.പി / യു.പി സ്കൂൾ", emoji: "🎒" },
    { slug: "high_school", name: "High School / HSS", malayalam: "ഹൈസ്കൂൾ / ഹയർ സെക്കൻഡറി", emoji: "🏫" },
    { slug: "college", name: "College / Poly / ITI", malayalam: "കോളേജ് / പോളി / ഐ.ടി.ഐ", emoji: "🎓" },
    { slug: "tuition_coaching", name: "Tuition / Coaching Centre", malayalam: "ട്യൂഷൻ / കോച്ചിംഗ് സെന്റർ", emoji: "📚" },
    { slug: "anganwadi_preschool", name: "Anganwadi / Pre-School", malayalam: "അങ്കണവാടി / പ്രീ-സ്കൂൾ", emoji: "🧸" },
  ],
  hospital: [
    { slug: "govt_hospital_phc", name: "Govt Hospital / PHC / CHC", malayalam: "സർക്കാർ ആശുപത്രി / പി.എച്ച്.സി", emoji: "🏥" },
    { slug: "private_hospital", name: "Private Hospital", malayalam: "സ്വകാര്യ ആശുപത്രി", emoji: "🏨" },
    { slug: "clinic_doctor", name: "Clinic / Doctor", malayalam: "ക്ലിനിക്ക് / ഡോക്ടർ", emoji: "🩺" },
    { slug: "ayurveda_homeo", name: "Ayurveda / Homeo", malayalam: "ആയുർവേദം / ഹോമിയോ", emoji: "🌿" },
    { slug: "lab_scan_ambulance", name: "Lab / Scan / Ambulance", malayalam: "ലാബ് / സ്കാൻ / ആംബുലൻസ്", emoji: "🚑" },
  ],
  hotel: [
    { slug: "restaurant_meals", name: "Restaurant / Meals", malayalam: "റസ്റ്റോറന്റ് / ഭക്ഷണശാല", emoji: "🍽️" },
    { slug: "tea_shop_snacks", name: "Tea Shop / Snacks", malayalam: "ചായക്കട / ലഘുഭക്ഷണം", emoji: "☕" },
    { slug: "biriyani_fastfood", name: "Biriyani / Fast Food", malayalam: "ബിരിയാണി / ഫാസ്റ്റ് ഫുഡ്", emoji: "🍛" },
    { slug: "bakery_juice", name: "Juice / Cool Bar / Cafe", malayalam: "ജ്യൂസ് / കൂൾബാർ / കഫേ", emoji: "🥤" },
    { slug: "catering_lodge", name: "Catering / Lodge", malayalam: "കാറ്ററിംഗ് / ലോഡ്ജ്", emoji: "🛎️" },
  ],
  emergency: [
    { slug: "police", name: "Police", malayalam: "പോലീസ്", emoji: "🚓" },
    { slug: "fire_force", name: "Fire & Rescue", malayalam: "ഫയർ ഫോഴ്സ്", emoji: "🚒" },
    { slug: "ambulance", name: "Ambulance", malayalam: "ആംബുലൻസ്", emoji: "🚑" },
    { slug: "blood_help", name: "Blood / Medical Help", malayalam: "രക്തദാനം / മെഡിക്കൽ സഹായം", emoji: "🩸" },
    { slug: "kseb_water_disaster", name: "KSEB / Water / Disaster", malayalam: "കെ.എസ്.ഇ.ബി / വാട്ടർ / ദുരന്തനിവാരണം", emoji: "⚡" },
  ],
  representatives: [
    { slug: "panchayat_member", name: "Panchayat / Ward Member", malayalam: "പഞ്ചായത്ത് / വാർഡ് മെമ്പർ", emoji: "🙋" },
    { slug: "mla_mp", name: "MLA / MP / Block / District", malayalam: "എം.എൽ.എ / എം.പി / ജില്ലാ-ബ്ലോക്ക്", emoji: "🏛️" },
    { slug: "public_leader", name: "Public / Committee Leader", malayalam: "പൊതുപ്രവർത്തകർ / സമിതി", emoji: "🤝" },
  ],
  home_products: [
    { slug: "furniture", name: "Furniture", malayalam: "ഫർണിച്ചർ", emoji: "🛋️" },
    { slug: "home_appliances", name: "Home Appliances", malayalam: "വീട്ടുപകരണങ്ങൾ", emoji: "🔌" },
    { slug: "water_filter_solar", name: "Water Filter / Solar / Inverter", malayalam: "വാട്ടർ ഫിൽറ്റർ / സോളാർ / ഇൻവെർട്ടർ", emoji: "💧" },
    { slug: "sanitary_tiles", name: "Tiles / Sanitary / Paint", malayalam: "ടൈൽസ് / സാനിറ്ററി / പെയിന്റ്", emoji: "🧱" },
  ],
  institutions_finance: [
    { slug: "bank", name: "Bank", malayalam: "ബാങ്ക്", emoji: "🏦" },
    { slug: "cooperative_society", name: "Co-operative Society", malayalam: "സഹകരണ സംഘം", emoji: "🏛️" },
    { slug: "ksfe_chitty_finance", name: "KSFE / Finance / Loan", malayalam: "കെ.എസ്.എഫ്.ഇ / ഫിനാൻസ് / ലോൺ", emoji: "💰" },
    { slug: "insurance_csc", name: "Insurance / CSC / Akshaya", malayalam: "ഇൻഷുറൻസ് / സി.എസ്.സി / അക്ഷയ", emoji: "🧾" },
  ],
  places_of_worship: [
    { slug: "mosque", name: "Mosque / Masjid", malayalam: "മസ്ജിദ് / പള്ളി", emoji: "🕌" },
    { slug: "temple", name: "Temple", malayalam: "ക്ഷേത്രം", emoji: "🛕" },
    { slug: "church", name: "Church", malayalam: "പള്ളി / ചർച്ച്", emoji: "⛪" },
    { slug: "other_worship", name: "Other Worship Place", malayalam: "മറ്റ് ആരാധനാലയങ്ങൾ", emoji: "🕯️" },
  ],
  entertainment: [
    { slug: "turf_sports", name: "Turf / Sports Club", malayalam: "ടർഫ് / സ്പോർട്സ് ക്ലബ്ബ്", emoji: "⚽" },
    { slug: "auditorium_hall", name: "Auditorium / Convention Hall", malayalam: "ഓഡിറ്റോറിയം / കൺവെൻഷൻ ഹാൾ", emoji: "🏛️" },
    { slug: "park_library_arts", name: "Library / Arts & Cultural", malayalam: "ലൈബ്രറി / കലാ-സാംസ്കാരികം", emoji: "📖" },
    { slug: "event_media", name: "Events / Photography / Media", malayalam: "ഇവന്റ്സ് / ഫോട്ടോഗ്രാഫി", emoji: "📸" },
  ],
  palliative_care: [
    { slug: "palliative_unit", name: "Palliative Care Unit", malayalam: "പാലിയേറ്റീവ് കെയർ യൂണിറ്റ്", emoji: "💚" },
    { slug: "home_nursing", name: "Home Nurse / Caretaker", malayalam: "ഹോം നഴ്സ് / കെയർടേക്കർ", emoji: "🩺" },
    { slug: "medical_equipment_loan", name: "Wheelchair / Bed / Equipment", malayalam: "വീൽചെയർ / മെഡിക്കൽ ഉപകരണങ്ങൾ", emoji: "♿" },
  ],
};

export function getSubCategoriesForCategory(
  categorySlug: string,
  customSections: DirectorySection[] = [],
): SubCategoryMeta[] {
  const normalizedCat =
    categorySlug === "shops"
      ? "shop"
      : categorySlug === "services"
        ? "service"
        : categorySlug === "hospitals"
          ? "hospital"
          : categorySlug === "schools"
            ? "school"
            : categorySlug === "hotels"
              ? "hotel"
              : categorySlug === "places-of-worship"
                ? "places_of_worship"
                : categorySlug === "palliative-care"
                  ? "palliative_care"
                  : categorySlug;

  const builtIn: SubCategoryMeta[] =
    normalizedCat === "shop"
      ? DEFAULT_SHOP_SUB_CATEGORIES
      : normalizedCat === "service"
        ? SERVICE_TYPES.map((s) => ({
            slug: s.slug,
            parentCategory: "service",
            name: s.name,
            malayalam: s.malayalam,
            emoji: s.emoji,
            badgeClass: s.badgeClass,
          }))
        : (EXTRA_BUILT_IN_SUB_CATEGORIES[normalizedCat] || []).map((item) => ({
            slug: item.slug,
            parentCategory: normalizedCat,
            name: item.name,
            malayalam: item.malayalam,
            emoji: item.emoji,
            badgeClass: item.badgeClass || "bg-slate-100 text-slate-800 ring-slate-200",
          }));

  const customForCat: SubCategoryMeta[] = customSections
    .filter(
      (sec) =>
        sec.isActive !== false &&
        (sec.parentSlug === normalizedCat || sec.parentSlug === categorySlug),
    )
    .map((sec) => ({
      slug: sec.slug,
      parentCategory: normalizedCat,
      name: sec.title,
      malayalam: sec.titleMl || sec.title,
      emoji: sec.emoji || "📌",
      badgeClass: "bg-emerald-100 text-emerald-800 ring-emerald-200",
    }));

  const merged = new Map<string, SubCategoryMeta>();
  for (const item of builtIn) {
    merged.set(item.slug, item);
  }
  for (const item of customForCat) {
    merged.set(item.slug, item);
  }
  return Array.from(merged.values());
}

/* --------------------------- Directory Sections --------------------------- */

export type DirectorySectionSlug = string;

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
    subtitle: "Bakeries, Garments, Hardware, Stationery & Stores",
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
    title: "Education",
    shortTitle: "Education",
    malayalam: "വിദ്യാഭ്യാസം",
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
  {
    slug: "representatives",
    href: "/directory/representatives",
    title: "Public Representatives",
    shortTitle: "Representatives",
    malayalam: "ജനപ്രതിനിധികൾ",
    shortMl: "ജനപ്രതിനിധി",
    subtitle: "Janapratinidhikal & Public / Social Workers",
    emoji: "🤝",
    gradient: "from-sky-500 to-blue-700",
    scope: "global",
    categories: ["representatives"],
  },
  {
    slug: "home_products",
    href: "/directory/home_products",
    title: "Home Products",
    shortTitle: "Home Products",
    malayalam: "വീട്ടിലെ ഉൽപ്പന്നം",
    shortMl: "വീട്ടുൽപ്പന്നം",
    subtitle: "Homemade Products & Local Makers Contact",
    emoji: "🧺",
    gradient: "from-lime-500 to-emerald-700",
    scope: "global",
    categories: ["home_products"],
  },
  {
    slug: "institutions_finance",
    href: "/directory/institutions_finance",
    title: "Institutions, Banks & Finance",
    shortTitle: "Banks & Finance",
    malayalam: "പൊതുസ്ഥാപനങ്ങൾ · ബാങ്ക് & ഫിനാൻഷ്യൽ",
    shortMl: "ബാങ്ക് & ഫിനാൻസ്",
    subtitle: "Public Institutions, Banks, Co-op & Financial Services",
    emoji: "🏦",
    gradient: "from-cyan-500 to-teal-700",
    scope: "global",
    categories: ["institutions_finance"],
  },
  {
    slug: "places-of-worship" as DirectorySectionSlug,
    href: "/directory/places-of-worship",
    title: "Places of Worship",
    shortTitle: "Worship",
    malayalam: "ആരാധനാലയങ്ങൾ",
    shortMl: "ആരാധനാലയങ്ങൾ",
    subtitle: "Temples, mosques, churches & spiritual centers",
    emoji: "🕌",
    gradient: "from-amber-600 to-orange-700",
    scope: "global",
    categories: ["places_of_worship"],
  },
  {
    slug: "entertainment" as DirectorySectionSlug,
    href: "/directory/entertainment",
    title: "Entertainment",
    shortTitle: "Entertainment",
    malayalam: "വിനോദ കേന്ദ്രങ്ങൾ",
    shortMl: "വിനോദ കേന്ദ്രങ്ങൾ",
    subtitle: "Parks, clubs, cultural spots & leisure hubs",
    emoji: "🎭",
    gradient: "from-purple-600 to-indigo-700",
    scope: "global",
    categories: ["entertainment"],
  },
  {
    slug: "palliative-care" as DirectorySectionSlug,
    href: "/directory/palliative-care",
    title: "Palliative Care",
    shortTitle: "Palliative Care",
    malayalam: "സാന്ത്വന പരിചരണം പാലിയേറ്റീവ്",
    shortMl: "സാന്ത്വന പരിചരണം പാലിയേറ്റീവ്",
    subtitle: "Home care, palliative units & support services",
    emoji: "🩺",
    gradient: "from-rose-600 to-pink-700",
    scope: "global",
    categories: ["palliative_care"],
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

export function mapCustomMainSections(
  customSections: DirectorySection[],
): DirectorySectionMeta[] {
  return customSections
    .filter((s) => !s.parentSlug && s.isActive)
    .map((s) => ({
      slug: s.slug,
      href: `/directory/${s.slug}`,
      title: s.title,
      shortTitle: s.title,
      malayalam: s.titleMl,
      shortMl: s.titleMl,
      subtitle: `${s.title} (${s.titleMl})`,
      emoji: s.emoji || "📌",
      gradient: s.isTownSpecific
        ? "from-emerald-500 to-teal-700"
        : "from-sky-500 to-blue-700",
      scope: s.isTownSpecific ? "town" : "global",
      categories: [s.slug],
    }));
}
