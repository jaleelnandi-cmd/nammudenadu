/** Shared, public contract. It contains operation names only, never credentials. */
export const ADMIN_RPC_PATH = "/api/admin/rpc";
export const ADMIN_RPC_ACTIONS = [
  "session.check",
  "session.end",
  "overview",
  "drivers.list",
  "drivers.create",
  "drivers.update",
  "drivers.delete",
  "drivers.password",
  "bookings.update",
  "towns.list",
  "towns.create",
  "towns.update",
  "towns.delete",
  "listings.list",
  "listings.create",
  "listings.update",
  "listings.delete",
  "settings.update",
] as const;
export type AdminRpcAction = (typeof ADMIN_RPC_ACTIONS)[number];
export type AdminRpcOperation = {
  action: AdminRpcAction;
  driverId?: number;
  townId?: number;
  listingId?: number;
  bookingId?: string;
  category?: string;
};

/** Only exact, same-origin application routes are eligible. Never forward an arbitrary URL. */
export function adminOperationFor(url: string, method = "GET"): AdminRpcOperation | null {
  if (!url.startsWith("/api/admin/") || url.startsWith("//")) return null;
  const parsed = new URL(url, "https://app.invalid");
  const path = parsed.pathname;
  const verb = method.toUpperCase();
  if (path === "/api/admin/me" && verb === "GET") return { action: "session.check" };
  if (path === "/api/admin/logout" && verb === "POST") return { action: "session.end" };
  if (path === "/api/admin/overview" && verb === "GET") return { action: "overview" };
  if (path === "/api/admin/settings" && verb === "POST") return { action: "settings.update" };
  if (path === "/api/admin/drivers") {
    if (verb === "GET") return { action: "drivers.list", category: parsed.searchParams.get("category") ?? undefined };
    if (verb === "POST") return { action: "drivers.create" };
  }
  const driver = /^\/api\/admin\/drivers\/([1-9]\d*)(\/password)?$/.exec(path);
  if (driver) {
    const driverId = Number(driver[1]);
    if (!Number.isSafeInteger(driverId) || driverId > 2147483647) return null;
    if (driver[2] && verb === "POST") return { action: "drivers.password", driverId };
    if (!driver[2] && verb === "PATCH") return { action: "drivers.update", driverId };
    if (!driver[2] && verb === "DELETE") return { action: "drivers.delete", driverId };
  }
  if (path === "/api/admin/towns") {
    if (verb === "GET") return { action: "towns.list" };
    if (verb === "POST") return { action: "towns.create" };
  }
  const town = /^\/api\/admin\/towns\/([1-9]\d*)$/.exec(path);
  if (town) {
    const townId = Number(town[1]);
    if (!Number.isSafeInteger(townId) || townId > 2147483647) return null;
    if (verb === "PATCH") return { action: "towns.update", townId };
    if (verb === "DELETE") return { action: "towns.delete", townId };
  }
  if (path === "/api/admin/listings") {
    if (verb === "GET") {
      const t = parsed.searchParams.get("townId");
      return {
        action: "listings.list",
        townId: t && /^[1-9]\d*$/.test(t) ? Number(t) : undefined,
        category: parsed.searchParams.get("category") ?? undefined,
      };
    }
    if (verb === "POST") return { action: "listings.create" };
  }
  const listing = /^\/api\/admin\/listings\/([1-9]\d*)$/.exec(path);
  if (listing) {
    const listingId = Number(listing[1]);
    if (!Number.isSafeInteger(listingId) || listingId > 2147483647) return null;
    if (verb === "PATCH") return { action: "listings.update", listingId };
    if (verb === "DELETE") return { action: "listings.delete", listingId };
  }
  const booking = /^\/api\/admin\/bookings\/([0-9a-f-]{36})$/i.exec(path);
  if (booking && verb === "POST") return { action: "bookings.update", bookingId: booking[1] };
  return null;
}
