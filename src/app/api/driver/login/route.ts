import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { drivers, towns } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { fail, handleApiError, parseJson } from "@/lib/api";
import {
  DRIVER_COOKIE,
  DRIVER_SESSION_MAX_AGE,
  createDriverToken,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { toDriverContact } from "@/lib/dto";
import { driverLoginSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/driver/login
 * Body: { mobile, password }
 * Issues a long-lived session cookie AND returns the token so the driver stays
 * logged in on this device (even inside preview iframes) until tapping Logout.
 */
export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const { mobile, password } = await parseJson(req, driverLoginSchema);

    const [row] = await db
      .select({ driver: drivers, town: towns })
      .from(drivers)
      .leftJoin(towns, eq(drivers.townId, towns.id))
      .where(eq(drivers.mobile, mobile))
      .limit(1);

    const driver = row?.driver;

    if (!driver || !(await verifyPassword(password, driver.passwordHash))) {
      return fail("Incorrect mobile number or password.", 401);
    }
    if (!driver.isActive) {
      return fail(
        "Your driver account is deactivated. Please contact the admin.",
        403,
      );
    }

    const token = await createDriverToken(driver);
    const res = NextResponse.json({
      driver: { ...toDriverContact(driver, row.town), isActive: driver.isActive },
      token,
    });
    setSessionCookie(res, req, DRIVER_COOKIE, token, DRIVER_SESSION_MAX_AGE);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
