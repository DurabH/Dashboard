import { z } from "zod";

export const MAINTENANCE_PURCHASE_TYPES = [
  "repair_consumable",
  "third_party",
  "asset_purchase",
] as const;

export type MaintenancePurchaseType =
  (typeof MAINTENANCE_PURCHASE_TYPES)[number];

export const MAINTENANCE_PURCHASE_TYPE_LABELS: Record<
  MaintenancePurchaseType,
  string
> = {
  repair_consumable: "Repair Consumables",
  third_party: "Third-party Purchase",
  asset_purchase: "Asset Purchase",
};

export const MAINTENANCE_STATUSES = [
  "paid",
  "pending",
  "partially_paid",
  "cancelled",
] as const;

export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceStatus, string> = {
  paid: "Paid",
  pending: "Pending",
  partially_paid: "Partially Paid",
  cancelled: "Cancelled",
};

export const MAINTENANCE_TRADES = [
  "carpentry",
  "plumbing",
  "civil_masonry",
  "electrical",
  "other",
] as const;

export type MaintenanceTrade = (typeof MAINTENANCE_TRADES)[number];

export const MAINTENANCE_TRADE_LABELS: Record<MaintenanceTrade, string> = {
  carpentry: "Carpentry",
  plumbing: "Plumbing",
  civil_masonry: "Civil / Masonry",
  electrical: "Electrical",
  other: "Other",
};

const nonNegativeAmountSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Enter an amount with up to 2 decimal places.")
  .refine((value) => Number(value) >= 0, "Amount cannot be negative.");

const positiveQuantitySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,3})?$/, "Enter a quantity with up to 3 decimal places.")
  .refine((value) => Number(value) > 0, "Quantity must be greater than zero.");

export const maintenanceBillItemSchema = z.object({
  description: z.string().trim().min(2).max(240),
  category: z.string().trim().min(2).max(120),
  locationId: z.string().uuid().optional(),
  quantity: positiveQuantitySchema,
  unit: z.string().trim().min(1).max(40),
  rate: nonNegativeAmountSchema,
});

export const createMaintenanceBillSchema = z.object({
  billDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid bill date."),
  billNumber: z.string().trim().max(80).optional(),
  supplier: z.string().trim().min(2).max(160),
  purchaseType: z.enum(MAINTENANCE_PURCHASE_TYPES),
  taxCharges: nonNegativeAmountSchema,
  paymentMode: z.string().trim().max(80).optional(),
  status: z.enum(["paid", "pending", "partially_paid"]),
  purchasedBy: z.string().trim().min(2).max(120),
  remarks: z.string().trim().max(500).optional(),
  items: z.array(maintenanceBillItemSchema).min(1, "Add at least one bill item."),
});

export const updateMaintenanceStatusSchema = z.object({
  billId: z.string().uuid("Invalid bill ID."),
  status: z.enum(["paid", "pending", "partially_paid"]),
});

export const cancelMaintenanceBillSchema = z.object({
  billId: z.string().uuid("Invalid bill ID."),
  reason: z.string().trim().min(3, "Provide a cancellation reason.").max(300),
});

export const createMaintenanceWorkLogSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid work date."),
  trade: z.enum(MAINTENANCE_TRADES),
  workDetails: z.string().trim().min(2, "Describe the completed work.").max(600),
  locationId: z.string().uuid("Select a valid location.").optional(),
  workerNames: z.string().trim().max(240).optional(),
  remarks: z.string().trim().max(500).optional(),
});
