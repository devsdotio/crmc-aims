import { z } from "zod";

import { APP_ROLES, PROFILE_STATUSES } from "@/server/shared/roles";

export const appRoleSchema = z.enum(APP_ROLES);
export const profileStatusSchema = z.enum(PROFILE_STATUSES);

/** Roles creatable via API (superadmin excluded — seed only). */
export const provisionableRoleSchema = z.enum(["admin", "staff", "borrower"]);

const passwordSchema = z
  .string()
  .min(8, "password must be at least 8 characters.")
  .max(128, "password is too long.");

/**
 * Standard 32-hex UUID regex.
 * Accepts RFC 4122 standard UUIDs as well as valid database seed UUIDs
 * (such as "00000000-0000-0000-0000-000000000001") which strict Zod v4 .uuid() rejects.
 */
export const UUID_HEX_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * Validates tenant identifier: either a 32-hex UUID or a slug (e.g. "crmc", "sji-test").
 */
export const tenantIdentifierSchema = z
  .string()
  .trim()
  .refine(
    (val) => UUID_HEX_REGEX.test(val) || /^[a-z0-9-]+$/i.test(val),
    { message: "tenantId must be a valid UUID or institution slug." }
  );

export const optionalTenantIdSchema = z
  .string()
  .trim()
  .transform((val) => (val === "" ? undefined : val))
  .pipe(tenantIdentifierSchema.optional())
  .nullable()
  .optional()
  .transform((val) => val ?? undefined);

export const optionalDepartmentIdSchema = z
  .string()
  .trim()
  .transform((val) => (val === "" ? undefined : val))
  .pipe(
    z
      .string()
      .refine((val) => UUID_HEX_REGEX.test(val), {
        message: "departmentId must be a valid UUID.",
      })
      .optional()
  )
  .nullable()
  .optional()
  .transform((val) => val ?? undefined);

export const createUserSchema = z
  .object({
    name: z.string().trim().min(1, "name is required.").max(255),
    email: z.string().trim().email("Valid email is required.").max(320),
    role: provisionableRoleSchema,
    departmentId: optionalDepartmentIdSchema,
    tenantId: optionalTenantIdSchema,
    /** Admin-set initial password. Required — no invite/email signup flow. */
    password: passwordSchema,
  })
  .superRefine((data, ctx) => {
    if (data.role === "borrower" && !data.departmentId) {
      ctx.addIssue({
        code: "custom",
        message: "A department is required for a department account.",
        path: ["departmentId"],
      });
    }
  });

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    role: provisionableRoleSchema.optional(),
    departmentId: z
      .string()
      .trim()
      .refine((val) => UUID_HEX_REGEX.test(val), {
        message: "departmentId must be a valid UUID.",
      })
      .nullable()
      .optional(),
    status: profileStatusSchema.optional(),
    /** Optional replacement password set by an admin. */
    password: passwordSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for an update.",
  });

/** Self-service profile fields only — never role, status, password, or department. */
export const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for an update.",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required."),
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from the current password.",
    path: ["newPassword"],
  });

export const listUsersQuerySchema = z.object({
  role: appRoleSchema.optional(),
  status: profileStatusSchema.optional(),
  search: z.string().trim().max(200).optional(),
  tenantId: z.union([z.literal("all"), tenantIdentifierSchema]).optional(),
});

export const userIdSchema = z
  .string()
  .refine((val) => UUID_HEX_REGEX.test(val), "User id must be a valid UUID.");

export type CreateUserBody = z.infer<typeof createUserSchema>;
export type UpdateUserBody = z.infer<typeof updateUserSchema>;
export type UpdateMeBody = z.infer<typeof updateMeSchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
