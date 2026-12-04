import "server-only";

import { NextResponse } from "next/server";
import type { z } from "zod";

/** Throw inside a route handler to return a clean JSON error. */
export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(message: string, status = 400, code?: string) {
  return NextResponse.json(
    code ? { error: message, code } : { error: message },
    { status },
  );
}

/** Parse + validate a JSON request body with a zod schema. */
export async function parseJson<T>(
  req: Request,
  schema: z.ZodType<T>,
): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, "Invalid JSON body");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    throw new ApiError(400, `${path}${issue?.message ?? "Invalid input"}`);
  }
  return result.data;
}

export function handleApiError(err: unknown) {
  if (err instanceof ApiError) return fail(err.message, err.status, err.code);
  console.error("[api] unexpected error", err);
  return fail("Something went wrong. Please try again.", 500);
}
