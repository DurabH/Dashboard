import { z } from "zod";

export const LIST_KINDS = [
  "departments",
  "cost_centers",
  "locations",
  "vendors",
] as const;

export type ListKind = (typeof LIST_KINDS)[number];

export const createDepartmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Department name must be at least 2 characters.")
    .max(120, "Department name is too long."),
  code: z.string().trim().max(40, "Code is too long.").optional(),
});

export const createCostCenterSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Cost center code is required.")
    .max(40, "Code is too long."),
  name: z
    .string()
    .trim()
    .min(2, "Cost center name must be at least 2 characters.")
    .max(120, "Name is too long."),
  departmentId: z.string().uuid("Invalid department.").optional(),
});

export const createLocationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Location name must be at least 2 characters.")
    .max(120, "Location name is too long."),
  area: z.string().trim().max(120, "Area is too long.").optional(),
});

export const createVendorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Vendor name must be at least 2 characters.")
    .max(160, "Vendor name is too long."),
  contactInfo: z.string().trim().max(200, "Contact info is too long.").optional(),
  notes: z.string().trim().max(300, "Notes are too long.").optional(),
});

export const toggleListActiveSchema = z.object({
  kind: z.enum(LIST_KINDS),
  id: z.string().uuid("Invalid record ID."),
  nextActive: z.boolean(),
});
