import { z } from "zod";

export const createTenantSchema = z.object({
  name: z.string().trim().min(2, "Institution name must be at least 2 characters."),
  slug: z
    .string()
    .trim()
    .min(2, "Slug must be at least 2 characters.")
    .regex(
      /^[a-z0-9-]+$/,
      "Slug must contain only lowercase alphanumeric characters and hyphens."
    ),
  branding: z.record(z.string(), z.unknown()).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
});

export const onboardTenantSchema = z.object({
  name: z.string().trim().min(2, "Institution name must be at least 2 characters."),
  slug: z
    .string()
    .trim()
    .min(2, "Slug must be at least 2 characters.")
    .regex(
      /^[a-z0-9-]+$/,
      "Slug must contain only lowercase alphanumeric characters and hyphens."
    ),
  adminName: z.string().trim().min(2, "Administrator name must be at least 2 characters."),
  adminEmail: z.string().trim().email("Valid email required for tenant administrator."),
  adminPassword: z.string().min(8, "Password must be at least 8 characters."),
  seedStarterData: z.boolean().default(true),
});

export const switchTenantSchema = z.object({
  tenantIdOrSlug: z.string().trim().min(1, "Tenant identifier or slug is required."),
});
