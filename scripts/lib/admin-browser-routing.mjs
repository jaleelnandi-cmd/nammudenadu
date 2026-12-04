// Test adapter: target logical API operations whether sent over ordinary
// endpoints or the JSON-body RPC transport. Never logs session credentials.
const mocks = new WeakMap();

export function adminRequestPath(request) {
  const url = new URL(request.url());
  if (url.pathname !== "/api/admin/rpc") return url.pathname;
  let body;
  try { body = request.postDataJSON(); } catch { return url.pathname; }
  const paths = {
    "session.check": "/api/admin/me", "session.end": "/api/admin/logout",
    overview: "/api/admin/overview", "drivers.list": "/api/admin/drivers",
    "drivers.create": "/api/admin/drivers",
    "drivers.update": `/api/admin/drivers/${body.driverId}`,
    "drivers.delete": `/api/admin/drivers/${body.driverId}`,
    "drivers.password": `/api/admin/drivers/${body.driverId}/password`,
    "bookings.update": `/api/admin/bookings/${body.bookingId}`,
  };
  return paths[body.action] || url.pathname;
}

export function adminRequestToken(request) {
  if (new URL(request.url()).pathname === "/api/admin/rpc") {
    try { return request.postDataJSON().sessionToken || null; } catch { return null; }
  }
  const headers = request.headers();
  return headers["x-nattu-vandi-session"] || headers.authorization?.replace(/^Bearer\s+/i, "") || null;
}

export async function interceptAdmin(page, path, handler) {
  let table = mocks.get(page);
  if (!table) {
    table = new Map();
    mocks.set(page, table);
    await page.route("**/api/admin/**", async (route) => {
      const callback = table.get(adminRequestPath(route.request()));
      if (callback) await callback(route);
      else await route.fallback();
    });
  }
  table.set(path, handler);
}

export function removeAdminIntercept(page, path) {
  mocks.get(page)?.delete(path);
}
