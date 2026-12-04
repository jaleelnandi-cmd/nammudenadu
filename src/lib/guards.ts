import "server-only";

import { ApiError } from "@/lib/api";
import { getAdminSession, getCurrentDriver } from "@/lib/auth";

export async function requireDriver() {
  const driver = await getCurrentDriver();
  if (!driver) throw new ApiError(401, "Please log in to the Driver Portal again.");
  return driver;
}

/** Only a valid, non-revoked server session can authorize an admin request. */
export async function requireAdmin() {
  const session = await getAdminSession();
  if (!session.admin) {
    throw new ApiError(401, "Please sign in to the Admin Panel.", session.code);
  }
  return session.admin;
}
