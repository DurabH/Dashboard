import { z } from "zod";

const amountSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount (up to 2 decimal places).")
  .refine((value) => Number(value) > 0, "Amount must be greater than zero.");

export const recordRevolvingFundExpenseSchema = z.object({
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
  category: z.enum(["refreshments", "daily_supplies", "other"]),
  description: z.string().trim().min(2).max(240),
  vendorName: z.string().trim().max(120).optional(),
  receiptReference: z.string().trim().max(120).optional(),
  amount: amountSchema,
});

export const reportIdSchema = z.object({
  reportId: z.string().uuid("Invalid report."),
});

export const reviewRevolvingFundReportSchema = z.object({
  reportId: z.string().uuid("Invalid report."),
  reviewNote: z.string().trim().max(300, "Review note is too long.").optional(),
});

export const reimburseRevolvingFundReportSchema = z.object({
  reportId: z.string().uuid("Invalid report."),
  movementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
  referenceNote: z.string().trim().max(200, "Reference is too long.").optional(),
});

export const adjustRevolvingFundAllocationSchema = z.object({
  newLimit: amountSchema,
  movementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date."),
  referenceNote: z.string().trim().max(200, "Reference is too long.").optional(),
});

export type RevolvingFundReportStatus =
  | "draft"
  | "submitted"
  | "reviewed"
  | "reimbursed"
  | "cancelled";

export const REVOLVING_FUND_REPORT_STATUS_LABELS: Record<
  RevolvingFundReportStatus,
  string
> = {
  draft: "Draft",
  submitted: "Marked sent to Finance",
  reviewed: "Finance review recorded",
  reimbursed: "Reimbursed",
  cancelled: "Cancelled",
};

export const REVOLVING_FUND_EXPENSE_CATEGORIES = [
  { value: "refreshments", label: "Refreshments" },
  { value: "daily_supplies", label: "Daily supplies" },
  { value: "other", label: "Other" },
] as const;
