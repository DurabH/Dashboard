import { z } from "zod";
import type { ModuleKey } from "@/shared/types/roles";

export const MODULE_KEYS: [ModuleKey, ...ModuleKey[]] = [
  "store",
  "dispatch",
  "finance",
  "petty-cash",
  "technical",
  "maintenance",
];

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Enter your password."),
  next: z.string().optional(),
});

export const createEmployeeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name is too long."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  moduleKey: z.enum(MODULE_KEYS, {
    errorMap: () => ({ message: "Select a valid module." }),
  }),
  jobTitle: z
    .string()
    .trim()
    .max(120, "Job title is too long.")
    .optional(),
  temporaryPassword: z
    .string()
    .min(8, "Initial password must be at least 8 characters.")
    .max(128, "Password is too long."),
});

export const deletionRequestActionSchema = z.object({
  targetProfileId: z.string().uuid("Invalid employee identifier."),
  reason: z.string().trim().max(300, "Reason is too long.").optional(),
});

export const cancelDeletionSchema = z.object({
  requestId: z.string().uuid("Invalid request identifier."),
});
