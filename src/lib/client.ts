import type { DriverSessionDTO } from "@/lib/types";
import { ADMIN_RPC_PATH, adminOperationFor } from "@/lib/admin-rpc-contract";

/**
 * Browser-side helpers: JSON fetch wrapper and resilient 3-tier persistence
 * (in-memory JS store + sessionStorage + localStorage) so sessions and bookings
 * work in standalone tabs, PWAs, Android WebViews, Safari Private Mode, AND
 * strict cross-origin preview iframes.
 */

export class ClientApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/* --------------------- Resilient 3-Tier Client Store ---------------------- */

const memoryStore = new Map<string, string>();

function readStore(key: string): string | null {
  // Never read a browser session from a shared server-side module instance.
  if (typeof window === "undefined") return null;
  const mem = memoryStore.get(key);
  if (mem !== undefined) return mem;

  try {
    const ss = window.sessionStorage?.getItem(key);
    if (ss !== null && ss !== undefined) {
      memoryStore.set(key, ss);
      return ss;
    }
  } catch {
    /* sessionStorage blocked */
  }

  try {
    const ls = window.localStorage?.getItem(key);
    if (ls !== null && ls !== undefined) {
      memoryStore.set(key, ls);
      return ls;
    }
  } catch {
    /* localStorage blocked */
  }

  return null;
}

function writeStore(key: string, value: string) {
  memoryStore.set(key, value);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage?.setItem(key, value);
  } catch {
    /* ignore */
  }
  try {
    window.localStorage?.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function removeStore(key: string) {
  memoryStore.delete(key);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage?.removeItem(key);
  } catch {
    /* ignore */
  }
  try {
    window.localStorage?.removeItem(key);
  } catch {
    /* ignore */
  }
}

/* ------------------------------- Keys ------------------------------------- */

const BOOKINGS_KEY = "vt_my_bookings";
const PROFILE_KEY = "vt_customer_profile";
const DEVICE_ID_KEY = "vt_device_id";
const DRIVER_CALLS_KEY = "vt_driver_calls";
const ADMIN_TOKEN_KEY = "vt_admin_token";
const ADMIN_IDENTITY_KEY = "vt_admin_identity";
const DRIVER_TOKEN_KEY = "vt_driver_token";
const DRIVER_IDENTITY_KEY = "vt_driver_identity";
const TOWN_SLUG_KEY = "nn_town_slug";
const TOWN_FREQ_KEY = "nn_town_freq";

/* ------------------------- Admin & Driver Sessions ------------------------ */

export type CachedAdminIdentity = { id: number; username: string };

export function getAdminToken(): string | null {
  return readStore(ADMIN_TOKEN_KEY);
}

export function getCachedAdminIdentity(): CachedAdminIdentity | null {
  const raw = readStore(ADMIN_IDENTITY_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CachedAdminIdentity>;
    if (typeof parsed.id === "number" && typeof parsed.username === "string") {
      return { id: parsed.id, username: parsed.username };
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function saveAdminToken(token: string, identity?: CachedAdminIdentity) {
  writeStore(ADMIN_TOKEN_KEY, token);
  if (identity) {
    writeStore(ADMIN_IDENTITY_KEY, JSON.stringify(identity));
  }
}

/** Remove only the credential that failed; don't erase a newer login in another tab. */
export function clearAdminToken(expectedToken: string | null = getAdminToken()) {
  if ((memoryStore.get(ADMIN_TOKEN_KEY) ?? null) === expectedToken) {
    memoryStore.delete(ADMIN_TOKEN_KEY);
    memoryStore.delete(ADMIN_IDENTITY_KEY);
  }
  if (typeof window === "undefined") return;
  for (const kind of ["sessionStorage", "localStorage"] as const) {
    try {
      const storage = window[kind];
      if (storage.getItem(ADMIN_TOKEN_KEY) === expectedToken) {
        storage.removeItem(ADMIN_TOKEN_KEY);
        storage.removeItem(ADMIN_IDENTITY_KEY);
      }
    } catch { /* Browser storage can be blocked. */ }
  }
}

/** Explicit user-requested reset; touches only admin sign-in keys. */
export function clearSavedAdminSignIn() {
  removeStore(ADMIN_TOKEN_KEY);
  removeStore(ADMIN_IDENTITY_KEY);
}

export function getDriverToken(): string | null {
  return readStore(DRIVER_TOKEN_KEY);
}

export function getCachedDriverIdentity(): DriverSessionDTO | null {
  const raw = readStore(DRIVER_IDENTITY_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DriverSessionDTO>;
    if (typeof parsed.id === "number" && typeof parsed.name === "string") {
      return parsed as DriverSessionDTO;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function saveDriverToken(token: string, driver?: DriverSessionDTO) {
  writeStore(DRIVER_TOKEN_KEY, token);
  if (driver) {
    writeStore(DRIVER_IDENTITY_KEY, JSON.stringify(driver));
  }
}

export function clearDriverToken() {
  removeStore(DRIVER_TOKEN_KEY);
  removeStore(DRIVER_IDENTITY_KEY);
}

/* ------------------------------ Fetch Helper ------------------------------ */

type FetchOptions = Omit<RequestInit, "body"> & {
  json?: unknown;
  body?: BodyInit;
  timeoutMs?: number;
};

/**
 * Requests are bounded and cancellable. This helper NEVER deletes a session:
 * an older request can finish after a newer login. Only the owning auth flow
 * may clear the credential it actually verified. Also reject HTML/proxy error
 * pages instead of treating an empty JSON object as a successful login.
 */
export async function apiFetch<T>(url: string, init: FetchOptions = {}): Promise<T> {
  const { json, headers: customHeaders, timeoutMs = 15000, signal, ...rest } = init;
  const isLogin = /\/(login|recover)(?:\?|$)/.test(url);
  const readToken = !isLogin && url.startsWith("/api/admin/")
    ? getAdminToken
    : !isLogin && url.startsWith("/api/driver/")
      ? getDriverToken
      : () => null;
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    // GET requests made with an old token may be retried once with the token
    // from a concurrent successful login. Never replay a mutation here.
    for (let attempt = 0; attempt < 2; attempt++) {
      const sentToken = readToken();
      const requestHeaders = new Headers(customHeaders);
      requestHeaders.set("Accept", "application/json");
      if (json !== undefined) requestHeaders.set("Content-Type", "application/json");
      const operation = adminOperationFor(url, rest.method ?? "GET");
      // Always route eligible admin operations over POST /api/admin/rpc (with
      // sessionToken when present, or cookie fallback when absent) so PATCH and
      // DELETE mutations never get blocked or stripped by proxies/webviews.
      const useBodySession = Boolean(operation && (json !== undefined || rest.body === undefined));
      let requestUrl = url;
      let requestMethod = rest.method;
      let requestBody = json !== undefined ? JSON.stringify(json) : rest.body;
      if (useBodySession) {
        requestUrl = ADMIN_RPC_PATH;
        requestMethod = "POST";
        requestHeaders.set("Content-Type", "application/json");
        requestHeaders.delete("Authorization");
        requestHeaders.delete("X-Nattu-Vandi-Session");
        requestBody = JSON.stringify({
          ...operation,
          ...(sentToken ? { sessionToken: sentToken } : {}),
          ...(json !== undefined ? { payload: json } : {}),
        });
      } else if (sentToken) {
        if (!requestHeaders.has("Authorization")) requestHeaders.set("Authorization", `Bearer ${sentToken}`);
        if (!requestHeaders.has("X-Nattu-Vandi-Session")) requestHeaders.set("X-Nattu-Vandi-Session", sentToken);
      }
      const response = await fetch(requestUrl, {
        ...rest,
        method: requestMethod,
        signal: controller.signal,
        cache: "no-store",
        credentials: "include",
        headers: requestHeaders,
        body: requestBody,
      });
      if (response.status === 401 && readToken() !== sentToken) {
        await response.body?.cancel();
        if (attempt === 0 && (rest.method ?? "GET").toUpperCase() === "GET" && readToken() && !signal?.aborted) continue;
        // A delayed failure for another session must never log out the new one.
        // Mutations are not replayed; the user may safely retry explicitly.
        throw new ClientApiError(409, "Your sign-in changed while this request was running. Please retry.", "SESSION_CHANGED");
      }
      let data: unknown;
      try {
        data = await response.json();
      } catch (err) {
        if (controller.signal.aborted) throw err;
        throw new ClientApiError(response.status || 502,
          "The server returned an unexpected response. Reload the app or open it in a new tab and try again.",
          "INVALID_RESPONSE");
      }
      if (!response.ok) {
        const obj = data && typeof data === "object" ? data as Record<string, unknown> : {};
        if (response.status === 403 && typeof obj.message === "string" && obj.message.toLowerCase().includes("traffic access token")) {
          throw new ClientApiError(403,
            "This preview is protected by the hosting platform. Reopen the app using the project's Preview button, not an old sandbox link.",
            "PREVIEW_ACCESS_REQUIRED");
        }
        throw new ClientApiError(response.status,
          typeof obj.error === "string" ? obj.error : `Request failed (${response.status}). Please try again.`,
          typeof obj.code === "string" ? obj.code : undefined);
      }
      return data as T;
    }
    throw new ClientApiError(401, "Your session has expired. Please sign in again.");
  } catch (err) {
    if (timedOut) {
      throw new ClientApiError(408, "The server took too long to respond. Check your connection and try again.", "REQUEST_TIMEOUT");
    }
    if (controller.signal.aborted || err instanceof ClientApiError) throw err;
    throw new ClientApiError(0, "Unable to reach the server. Check your internet connection and try again.", "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

/* ------------------------- Customer Local Storage ------------------------- */

/** Persistent anonymous device identifier used to link calls & prevent duplicate ratings. */
export function getOrCreateDeviceId(): string {
  let id = readStore(DEVICE_ID_KEY);
  if (!id || id.length < 8) {
    id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    writeStore(DEVICE_ID_KEY, id);
  }
  return id;
}

/** Save the most recent call record UUID per driver on this device. */
export function saveDriverCallId(driverId: number, callId: string) {
  try {
    const map = JSON.parse(readStore(DRIVER_CALLS_KEY) ?? "{}") as Record<
      string,
      { callId: string; ts: number }
    >;
    map[String(driverId)] = { callId, ts: Date.now() };
    writeStore(DRIVER_CALLS_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

export function getDriverCallId(driverId: number): string | null {
  try {
    const map = JSON.parse(readStore(DRIVER_CALLS_KEY) ?? "{}") as Record<
      string,
      { callId: string; ts: number }
    >;
    const entry = map[String(driverId)];
    if (entry && typeof entry.callId === "string" && Date.now() - entry.ts < 48 * 3600 * 1000) {
      return entry.callId;
    }
    return null;
  } catch {
    return null;
  }
}

/** Booking IDs saved on this device (newest first). */
export function getSavedBookingIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(readStore(BOOKINGS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function saveBookingId(id: string) {
  const ids = [id, ...getSavedBookingIds().filter((x) => x !== id)].slice(0, 30);
  writeStore(BOOKINGS_KEY, JSON.stringify(ids));
}

export function removeBookingId(id: string) {
  writeStore(
    BOOKINGS_KEY,
    JSON.stringify(getSavedBookingIds().filter((x) => x !== id)),
  );
}

export type CustomerProfile = { mobile: string; name: string };

/** Remember the customer's mobile/name so the next booking is one tap faster. */
export function getCustomerProfile(): CustomerProfile {
  try {
    const parsed = JSON.parse(readStore(PROFILE_KEY) ?? "{}") as Partial<CustomerProfile>;
    return { mobile: parsed.mobile ?? "", name: parsed.name ?? "" };
  } catch {
    return { mobile: "", name: "" };
  }
}

export function saveCustomerProfile(profile: CustomerProfile) {
  writeStore(PROFILE_KEY, JSON.stringify(profile));
}

/* ------------------------- Selected Town / Village ------------------------ */

/** Returns `"all"` or the selected town slug, or `null` when not yet chosen. */
export function getSavedTownSlug(): string | null {
  return readStore(TOWN_SLUG_KEY);
}

/** Returns a map of `townSlug -> visit/selection count` stored on this device. */
export function getTownFrequencies(): Record<string, number> {
  const raw = readStore(TOWN_FREQ_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

/** Increments the local visit count for a specific town/village slug. */
export function recordTownVisit(slug: string) {
  if (!slug || slug === "all") return;
  const freq = getTownFrequencies();
  freq[slug] = (freq[slug] ?? 0) + 1;
  writeStore(TOWN_FREQ_KEY, JSON.stringify(freq));
}

/** Returns the most frequently visited town slug on this device (if any). */
export function getMostFrequentTownSlug(validSlugs?: string[]): string | null {
  const freq = getTownFrequencies();
  let bestSlug: string | null = null;
  let bestCount = 0;
  for (const [slug, cnt] of Object.entries(freq)) {
    if (validSlugs && !validSlugs.includes(slug)) continue;
    if (cnt > bestCount) {
      bestCount = cnt;
      bestSlug = slug;
    }
  }
  return bestSlug;
}

/**
 * Persists the user's selected town (`slug` or `"all"`) in client storage AND
 * in a lightweight first-party cookie (`nn_town_slug`) so Server Components
 * filter by the selected town automatically across routes.
 */
export function saveSelectedTownSlug(slug: string) {
  writeStore(TOWN_SLUG_KEY, slug);
  if (typeof document !== "undefined") {
    try {
      const secure = window.location.protocol === "https:" ? "; Secure; SameSite=None; Partitioned" : "; SameSite=Lax";
      document.cookie = `${TOWN_SLUG_KEY}=${encodeURIComponent(slug)}; Path=/; Max-Age=${60 * 60 * 24 * 365}${secure}`;
    } catch {
      /* ignore */
    }
  }
}
