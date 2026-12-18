import { z } from "zod";

import { CATEGORY_SLUGS } from "@/lib/categories";
import {
  DIRECTORY_CATEGORY_SLUGS,
  SERVICE_TYPE_SLUGS,
  isGlobalDirectoryCategory,
} from "@/lib/directory";

/**
 * Normalise an Indian mobile number to its 10-digit form.
 * Accepts "+91 98460 12345", "098460 12345", "9846012345" etc.
 * Returns null when the input is not a valid Indian mobile number.
 */
export function normalizeMobile(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return digits;
}

/**
 * Normalise any directory phone number (mobile, STD landline like 0496-2690220,
 * toll-free 1800..., or emergency 100/108).
 */
export function normalizeDirectoryPhone(input: string): string | null {
  const trimmed = input.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 3 || digits.length > 15) return null;
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return hasPlus ? `+${digits}` : digits;
}

export function slugifyTown(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export const mobileSchema = z
  .string()
  .trim()
  .min(1, "Mobile number is required")
  .transform((value, ctx) => {
    const normalized = normalizeMobile(value);
    if (!normalized) {
      ctx.addIssue({
        code: "custom",
        message: "Enter a valid 10-digit Indian mobile number",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const directoryPhoneSchema = z
  .string()
  .trim()
  .min(3, "Phone number is required")
  .max(24)
  .transform((value, ctx) => {
    const normalized = normalizeDirectoryPhone(value);
    if (!normalized) {
      ctx.addIssue({
        code: "custom",
        message: "Enter a valid mobile, landline, or helpline number",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const categorySchema = z.enum(CATEGORY_SLUGS);
export const directoryCategorySchema = z.enum(DIRECTORY_CATEGORY_SLUGS);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const optionalTownIdSchema = z
  .union([z.number().int().positive(), z.null(), z.undefined()])
  .transform((v) => (typeof v === "number" ? v : null));

export const createTownSchema = z.object({
  name: z.string().trim().min(2, "Town / village name is required").max(120),
  nameMl: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v ? v : "")),
  isActive: z.boolean().optional(),
});

export const updateTownSchema = z.object({
  name: z.string().trim().min(2, "Town name must be at least 2 characters").max(120).optional(),
  nameMl: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v ? v : undefined)),
  isActive: z.boolean().optional(),
});

const optionalServiceTypeSchema = z
  .string()
  .trim()
  .max(64)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

export const createListingSchema = z
  .object({
    townId: optionalTownIdSchema,
    category: z.string().trim().min(1, "Section is required").max(80),
    serviceType: optionalServiceTypeSchema,
    name: z.string().trim().min(2, "Establishment name is required").max(180),
    address: z.string().trim().max(500).optional().nullable().transform((v) => (v && v.length > 0 ? v : "Nandi Bazar")),
    phone: directoryPhoneSchema,
    notes: optionalText(500),
    isActive: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {

    if (data.category === "service") {
      if (!data.serviceType) {
        ctx.addIssue({
          code: "custom",
          path: ["serviceType"],
          message: "Please select a service type (e.g. Workshop, AC, CCTV)",
        });
      }
    }
  });

export const updateListingSchema = z
  .object({
    townId: optionalTownIdSchema.optional(),
    category: z.string().trim().min(1, "Section is required").max(80).optional(),
    serviceType: optionalServiceTypeSchema,
    name: z.string().trim().min(2).max(180).optional(),
    address: z.string().trim().min(2).max(500).optional(),
    phone: directoryPhoneSchema.optional(),
    notes: optionalText(500),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999999).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const vehicleSlugs = new Set([
      "auto",
      "car",
      "goods",
      "goods-vehicle",
      "traveller",
      "bus",
      "vehicle",
      "taxi",
      "lorry",
      "three-wheeler",
      "two-wheeler",
    ]);
    if (data.category === "service" && data.serviceType !== undefined) {
      const val = String(data.serviceType || "").trim().toLowerCase();
      const isValidService = val && SERVICE_TYPE_SLUGS.includes(val as (typeof SERVICE_TYPE_SLUGS)[number]);
      const isValidVehicle = val && vehicleSlugs.has(val);
      if (!val || (!isValidService && !isValidVehicle)) {
        ctx.addIssue({
          code: "custom",
          path: ["serviceType"],
          message: "Please select a valid service type",
        });
      }
    }
  });

export const createBookingSchema = z
  .object({
    category: categorySchema,
    townId: optionalTownIdSchema,
    pickupLocation: z.string().trim().min(2, "Pickup location is required").max(300),
    dropLocation: z.string().trim().min(2, "Drop location is required").max(300),
    isNow: z.boolean(),
    scheduledAt: z.string().datetime({ offset: true }).optional().nullable(),
    notes: optionalText(1000),
    customerMobile: mobileSchema,
    customerName: optionalText(120),
  })
  .superRefine((data, ctx) => {
    if (!data.isNow && !data.scheduledAt) {
      ctx.addIssue({
        code: "custom",
        path: ["scheduledAt"],
        message: "Please select a date & time",
      });
    }
  });

export const driverLoginSchema = z.object({
  mobile: mobileSchema,
  password: z.string().min(1, "Password is required"),
});

export const adminLoginSchema = z.object({
  username: z.string().trim().min(1, "User ID / Mobile is required"),
  password: z.string().min(1, "Password is required"),
});

export const updateAdminCredentialsSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newUsername: z
      .string()
      .trim()
      .min(3, "Admin User ID must be at least 3 characters")
      .max(64)
      .regex(
        /^[A-Za-z0-9_.-]+$/,
        "Admin User ID may only contain letters, numbers, . _ -",
      )
      .optional(),
    newPassword: z
      .string()
      .min(6, "New password must be at least 6 characters")
      .max(72)
      .optional(),
  })
  .refine((d) => Boolean(d.newUsername || d.newPassword), {
    message: "Enter a new Admin User ID, a new password, or both.",
  });

export const passwordSchema = z
  .string()
  .min(4, "Password must be at least 4 characters")
  .max(72);

export const createDriverSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  mobile: mobileSchema,
  password: passwordSchema,
  vehicleCategory: categorySchema,
  townId: optionalTownIdSchema,
  vehicleNumber: z
    .string()
    .trim()
    .min(3, "Vehicle number is required")
    .max(32)
    .transform((v) => v.toUpperCase()),
  vehicleNotes: optionalText(500),
  isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999999).nullable().optional(),
});

export const updateDriverSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  mobile: mobileSchema.optional(),
  vehicleCategory: categorySchema.optional(),
  townId: optionalTownIdSchema.optional(),
  vehicleNumber: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .transform((v) => v.toUpperCase())
    .optional(),
  vehicleNotes: optionalText(500),
  isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999999).nullable().optional(),
});

export const resetPasswordSchema = z.object({
  password: passwordSchema,
});

const deviceIdSchema = z
  .string()
  .trim()
  .max(64)
  .optional()
  .nullable()
  .transform((v) => (v && v.length >= 6 ? v : null));

export const logDriverCallSchema = z.object({
  deviceId: deviceIdSchema,
  customerMobile: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? normalizeMobile(v) : null)),
  customerName: optionalText(120),
});

export const ratingValueSchema = z
  .number()
  .int("Star rating must be a whole number from 1 to 5")
  .min(1, "Please select between 1 and 5 stars")
  .max(5, "Star rating cannot exceed 5 stars");

export const submitBookingReviewSchema = z.object({
  source: z.literal("booking"),
  bookingId: z.string().uuid("Invalid booking reference"),
  rating: ratingValueSchema,
  comment: optionalText(500),
  deviceId: deviceIdSchema,
});

export const submitCallReviewSchema = z.object({
  source: z.literal("call"),
  driverId: z.number().int().positive("Invalid driver ID"),
  callId: z
    .string()
    .uuid()
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  customerMobile: mobileSchema,
  customerName: optionalText(120),
  rating: ratingValueSchema,
  comment: optionalText(500),
  deviceId: deviceIdSchema,
});

export const submitReviewSchema = z.discriminatedUnion("source", [
  submitBookingReviewSchema,
  submitCallReviewSchema,
]);


