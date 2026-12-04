import type { VehicleCategory } from "@/db/schema";

export type CategoryMeta = {
  slug: VehicleCategory;
  name: string;
  subtitle: string;
  malayalam: string;
  emoji: string;
  image: string;
  /** Tailwind gradient classes for category header accents */
  gradient: string;
  /** Short hint shown on the booking form */
  loadHint: string;
};

/**
 * The 5 vehicle categories ordered for the 2-column home screen grid:
 *   Row 1: Auto, Car
 *   Row 2: Goods Vehicle, Traveller
 *   Row 3: Bus
 */
export const CATEGORIES: CategoryMeta[] = [
  {
    slug: "auto",
    name: "Auto",
    subtitle: "Auto Taxi",
    malayalam: "ഓട്ടോ",
    emoji: "🛺",
    image: "/images/vehicles/auto.png",
    gradient: "from-amber-400 to-orange-500",
    loadHint: "e.g. 2 passengers, luggage",
  },
  {
    slug: "car",
    name: "Car",
    subtitle: "Car / Taxi",
    malayalam: "കാർ / ടാക്സി",
    emoji: "🚗",
    image: "/images/vehicles/car.png",
    gradient: "from-sky-400 to-blue-600",
    loadHint: "e.g. 4 passengers, airport drop",
  },
  {
    slug: "goods",
    name: "Goods Vehicle",
    subtitle: "Goods / Cargo",
    malayalam: "ഗുഡ്സ് വാഹനം",
    emoji: "🚚",
    image: "/images/vehicles/goods.png",
    gradient: "from-emerald-400 to-green-600",
    loadHint: "e.g. 20 bags of cement, household shifting",
  },
  {
    slug: "traveller",
    name: "Traveller",
    subtitle: "Tempo Traveller",
    malayalam: "ട്രാവലർ",
    emoji: "🚐",
    image: "/images/vehicles/traveller.png",
    gradient: "from-violet-400 to-purple-600",
    loadHint: "e.g. 12 passengers, 2-day trip",
  },
  {
    slug: "bus",
    name: "Bus",
    subtitle: "Tourist Bus",
    malayalam: "ടൂറിസ്റ്റ് ബസ്",
    emoji: "🚌",
    image: "/images/vehicles/bus.png",
    gradient: "from-rose-400 to-red-600",
    loadHint: "e.g. 40 passengers, pilgrimage trip",
  },
];

export const CATEGORY_SLUGS = CATEGORIES.map((c) => c.slug) as [
  VehicleCategory,
  ...VehicleCategory[],
];

export function getCategory(slug: string): CategoryMeta | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}

export function isVehicleCategory(value: string): value is VehicleCategory {
  return CATEGORY_SLUGS.includes(value as VehicleCategory);
}
