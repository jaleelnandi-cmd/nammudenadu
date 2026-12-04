import { z } from "zod";
import { ADMIN_RPC_ACTIONS } from "@/lib/admin-rpc-contract";
import { withAdminSessionToken } from "@/lib/admin-request-context";
import { ApiError, fail, handleApiError } from "@/lib/api";
import { requireAdmin } from "@/lib/guards";

// Reuse the existing authorized handlers and their validation/business rules.
import { GET as checkSession } from "@/app/api/admin/me/route";
import { POST as endSession } from "@/app/api/admin/logout/route";
import { GET as overview } from "@/app/api/admin/overview/route";
import { GET as listDrivers, POST as createDriver } from "@/app/api/admin/drivers/route";
import { PATCH as updateDriver, DELETE as deleteDriver } from "@/app/api/admin/drivers/[id]/route";
import { POST as resetDriverPassword } from "@/app/api/admin/drivers/[id]/password/route";
import { POST as updateBooking } from "@/app/api/admin/bookings/[id]/route";
import { GET as listTowns, POST as createTown } from "@/app/api/admin/towns/route";
import { PATCH as updateTown, DELETE as deleteTown } from "@/app/api/admin/towns/[id]/route";
import { GET as listListings, POST as createListing } from "@/app/api/admin/listings/route";
import { PATCH as updateListing, DELETE as deleteListing } from "@/app/api/admin/listings/[id]/route";
import { POST as updateSettings } from "@/app/api/admin/settings/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const envelope = z.object({
  // Optional: when omitted, the server verifies the HttpOnly session cookie.
  // When provided, that explicit token is strictly authoritative.
  sessionToken: z.string().min(1).max(512).optional(),
  action: z.enum(ADMIN_RPC_ACTIONS),
  driverId: z.number().int().positive().max(2147483647).optional(),
  townId: z.number().int().positive().max(2147483647).optional(),
  listingId: z.number().int().positive().max(2147483647).optional(),
  bookingId: z.string().uuid().optional(),
  category: z.string().max(32).optional(),
  payload: z.unknown().optional(),
}).strict();

/**
 * Credential-bearing POST transport for gateways that strip Cookie/Authorization
 * and custom session headers.
 */
export async function POST(req: Request) {
  try {
    if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return fail("This endpoint accepts JSON requests only.", 415);
    }
    if (Number(req.headers.get("content-length") ?? 0) > 32768) return fail("Request is too large.", 413);
    const reader = req.body?.getReader();
    if (!reader) return fail("JSON request is required.", 400);
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        total += part.value.byteLength;
        if (total > 32768) { await reader.cancel(); return fail("Request is too large.", 413); }
        chunks.push(part.value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const raw = new TextDecoder().decode(bytes);
    let data: unknown;
    try { data = JSON.parse(raw); } catch { return fail("Invalid JSON request.", 400); }
    const checked = envelope.safeParse(data);
    if (!checked.success) return fail("Invalid admin request.", 400);
    const input = checked.data;

    const runOperation = async () => {
      if (input.action !== "session.end") await requireAdmin();

      const makeRequest = (path: string, method: string, payload?: unknown) => new Request(new URL(path, req.url), {
        method,
        headers: { "Content-Type": "application/json" },
        ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
      });
      const driverParams = () => {
        if (!input.driverId) throw new ApiError(400, "Driver ID is required.");
        return { params: Promise.resolve({ id: String(input.driverId) }) };
      };
      const townParams = () => {
        if (!input.townId) throw new ApiError(400, "Town ID is required.");
        return { params: Promise.resolve({ id: String(input.townId) }) };
      };
      const listingParams = () => {
        if (!input.listingId) throw new ApiError(400, "Listing ID is required.");
        return { params: Promise.resolve({ id: String(input.listingId) }) };
      };
      let response: Response;
      switch (input.action) {
        case "session.check": response = await checkSession(); break;
        case "session.end": response = await endSession(req); break;
        case "overview": response = await overview(); break;
        case "drivers.list": {
          const query = new URLSearchParams();
          if (input.category) query.set("category", input.category);
          response = await listDrivers(makeRequest(`/api/admin/drivers?${query}`, "GET"));
          break;
        }
        case "drivers.create": response = await createDriver(makeRequest("/api/admin/drivers", "POST", input.payload ?? {})); break;
        case "drivers.update": response = await updateDriver(makeRequest("/api/admin/drivers", "PATCH", input.payload ?? {}), driverParams()); break;
        case "drivers.delete": response = await deleteDriver(makeRequest("/api/admin/drivers", "DELETE"), driverParams()); break;
        case "drivers.password": response = await resetDriverPassword(makeRequest("/api/admin/drivers", "POST", input.payload ?? {}), driverParams()); break;
        case "towns.list": response = await listTowns(); break;
        case "towns.create": response = await createTown(makeRequest("/api/admin/towns", "POST", input.payload ?? {})); break;
        case "towns.update": response = await updateTown(makeRequest("/api/admin/towns", "PATCH", input.payload ?? {}), townParams()); break;
        case "towns.delete": response = await deleteTown(makeRequest("/api/admin/towns", "DELETE"), townParams()); break;
        case "listings.list": {
          const query = new URLSearchParams();
          if (input.townId) query.set("townId", String(input.townId));
          if (input.category) query.set("category", input.category);
          response = await listListings(makeRequest(`/api/admin/listings?${query}`, "GET"));
          break;
        }
        case "listings.create": response = await createListing(makeRequest("/api/admin/listings", "POST", input.payload ?? {})); break;
        case "listings.update": response = await updateListing(makeRequest("/api/admin/listings", "PATCH", input.payload ?? {}), listingParams()); break;
        case "listings.delete": response = await deleteListing(makeRequest("/api/admin/listings", "DELETE"), listingParams()); break;
        case "settings.update": response = await updateSettings(makeRequest("/api/admin/settings", "POST", input.payload ?? {})); break;
        case "bookings.update": {
          if (!input.bookingId) throw new ApiError(400, "Booking ID is required.");
          response = await updateBooking(makeRequest("/api/admin/bookings", "POST", input.payload ?? {}), {
            params: Promise.resolve({ id: input.bookingId }),
          });
          break;
        }
      }
      response.headers.set("Cache-Control", "private, no-store, max-age=0");
      response.headers.set("X-Content-Type-Options", "nosniff");
      return response;
    };

    if (input.sessionToken !== undefined) {
      return await withAdminSessionToken(input.sessionToken, runOperation);
    }
    return await runOperation();
  } catch (err) {
    return handleApiError(err);
  }
}
