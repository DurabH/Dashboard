import { z } from "zod";

export const PETTY_CASH_CATEGORIES = [
  "refreshments",
  "advance",
  "vendor_payment",
  "maintenance_cash",
  "other",
] as const;

export type PettyCashCategory = (typeof PETTY_CASH_CATEGORIES)[number];

export const PETTY_CASH_CATEGORY_LABELS: Record<PettyCashCategory, string> = {
  refreshments: "Refreshments",
  advance: "Cash Advance",
  vendor_payment: "Vendor Payment",
  maintenance_cash: "Maintenance Cash",
  other: "Other",
};

export const PETTY_CASH_STATUSES = [
  "unbilled",
  "settled",
  "handed_to_finance",
  "cancelled",
] as const;

export type PettyCashStatus = (typeof PETTY_CASH_STATUSES)[number];

export const PETTY_CASH_STATUS_LABELS: Record<PettyCashStatus, string> = {
  unbilled: "Unbilled / Pending",
  settled: "Settled / Billed",
  handed_to_finance: "Handed to Finance",
  cancelled: "Cancelled",
};

const amountSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount (up to 2 decimal places).")
  .refine((v) => Number(v) > 0, "Amount must be greater than zero.");

export const createPettyCashSchema = z.object({
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
  recipientName: z
    .string()
    .trim()
    .min(2, "Enter who received the cash (To).")
    .max(120, "Recipient name is too long."),
  purpose: z
    .string()
    .trim()
    .min(2, "Enter the purpose.")
    .max(240, "Purpose is too long."),
  category: z.enum(PETTY_CASH_CATEGORIES),
  departmentId: z.string().uuid("Invalid department.").optional(),
  vendorId: z.string().uuid("Invalid vendor.").optional(),
  currency: z.enum(["PKR", "USD"]).default("PKR"),
  amountGiven: amountSchema,
  notes: z.string().trim().max(300, "Notes are too long.").optional(),
});

export const addMovementSchema = z.object({
  entryId: z.string().uuid("Invalid entry ID."),
  movementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
  movementType: z.enum(["bill", "return"]),
  amount: amountSchema,
  referenceNote: z.string().trim().max(200, "Note is too long.").optional(),
});

export const handoffFinanceSchema = z.object({
  entryId: z.string().uuid("Invalid entry ID."),
});

export const cancelPettyCashSchema = z.object({
  entryId: z.string().uuid("Invalid entry ID."),
  reason: z
    .string()
    .trim()
    .min(3, "Provide a cancellation reason.")
    .max(300, "Reason is too long."),
});
