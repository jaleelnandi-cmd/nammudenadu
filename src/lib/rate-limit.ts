import "server-only";

/**
 * Tiny in-memory fixed-window rate limiter (per server process).
 * Used to slow down brute-force attempts on the admin recovery endpoint.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function clientKey(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

/** Returns true if the request is allowed, false if the limit is exceeded. */
export function checkRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}
