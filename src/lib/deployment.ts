/** Only an explicitly configured public HTTPS origin is advertised for installation. */
export function publicAppOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" ||
      host.endsWith(".localhost") || host.endsWith(".e2b.app") || host.endsWith(".e2b.dev")) return null;
    return url.origin;
  } catch { return null; }
}

export const PUBLIC_APP_ORIGIN = publicAppOrigin(process.env.NEXT_PUBLIC_APP_URL);
