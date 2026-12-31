import { z } from "zod";

export const STORE_REQUEST_STATUSES = [
  "open",
  "stock_available",
  "purchasing",
  "partially_issued",
  "issued",
  "cancelled",
] as const;
export type StoreRequestStatus = (typeof STORE_REQUEST_STATUSES)[number];

export const STORE_PHYSICAL_ISSUE_STATUSES = [
  "not_issued",
  "partially_issued",
  "issued",
] as const;
export type StorePhysicalIssueStatus = (typeof STORE_PHYSICAL_ISSUE_STATUSES)[number];

export const STORE_PHYSICAL_ISSUE_STATUS_LABELS: Record<StorePhysicalIssueStatus, string> = {
  not_issued: "Not issued",
  partially_issued: "Partially issued",
  issued: "Issued",
};

export const STORE_REQUEST_STATUS_LABELS: Record<StoreRequestStatus, string> = {
  open: "Open",
  stock_available: "Stock Available",
  purchasing: "Purchasing",
  partially_issued: "Partially Issued",
  issued: "Issued",
  cancelled: "Cancelled",
};

export const STORE_PR_STATUSES = ["open", "sent_to_procurement", "po_placed", "cancelled"] as const;
export type StorePRStatus = (typeof STORE_PR_STATUSES)[number];

export const STORE_PR_STATUS_LABELS: Record<StorePRStatus, string> = {
  open: "Open",
  sent_to_procurement: "Sent to Procurement",
  po_placed: "PO Placed",
  cancelled: "Cancelled",
};

export const STORE_GRN_STATUSES = ["received", "partial", "cancelled"] as const;
export type StoreGRNStatus = (typeof STORE_GRN_STATUSES)[number];

const positiveQuantity = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,3})?$/, "Enter a quantity with up to 3 decimal places.")
  .refine((value) => Number(value) > 0, "Quantity must be greater than zero.");

const nonNegativeQuantity = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,3})?$/, "Enter a quantity with up to 3 decimal places.")
  .refine((value) => Number(value) >= 0, "Quantity cannot be negative.");

const nonNegativeAmount = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Enter an amount with up to 2 decimal places.")
  .refine((value) => Number(value) >= 0, "Amount cannot be negative.");

const unitOfMeasure = z.string().trim().min(1).max(40);

export const createStoreInventoryItemSchema = z.object({
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().max(120).optional(),
  unit: unitOfMeasure,
  reorderLevel: nonNegativeQuantity,
});

export const createStoreRequestSchema = z.object({
  requestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  departmentId: z.string().uuid().optional(),
  costCenterId: z.string().uuid().optional(),
  requestedBy: z.string().trim().min(2).max(120).optional(),
  remarks: z.string().trim().max(500).optional(),
  items: z.array(z.object({
    inventoryItemId: z.string().uuid().optional(),
    itemName: z.string().trim().min(2).max(160),
    description: z.string().trim().max(500).optional().or(z.literal("")),
    quantity: positiveQuantity,
    unit: unitOfMeasure,
    rate: z.coerce.number().min(0).optional(),
    amount: z.coerce.number().min(0).optional(),
    code: z.string().trim().max(10).optional().or(z.literal("")),
    departmentQuantities: z.record(z.string(), z.coerce.number().min(0)).optional(),
  })).min(1),
});

export const createStorePRSchema = z.object({
  demandReceivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departmentId: z.string().uuid(),
  costCenterCode: z.string().trim().max(80).optional(),
  glAccount: z.string().trim().max(80).optional(),
  prNumber: z.string().trim().max(80).optional(),
  itemsDescription: z.string().trim().min(2).max(2000),
  amount: nonNegativeAmount,
  sentBackDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  remarks: z.string().trim().max(500).optional(),
});

export const createStoreGRNSchema = z.object({
  invoiceReceivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departmentId: z.string().uuid(),
  purchaseRequisitionId: z.string().uuid().optional(),
  grnType: z.string().trim().min(1).max(80).default("goods"),
  grnNumber: z.string().trim().max(80).optional(),
  amount: nonNegativeAmount,
  itemsDescription: z.string().trim().min(2).max(2000),
  poNumber: z.string().trim().max(80).optional(),
  sentBackDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  remarks: z.string().trim().max(500).optional(),
});

export const updateStorePhysicalIssueStatusSchema = z.object({
  requestId: z.string().uuid(),
  issueStatus: z.enum(STORE_PHYSICAL_ISSUE_STATUSES),
});

const optionalDemandText = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(""));

export const confirmStoreDemandImportSchema = z.object({
  importId: z.string().uuid(),
  requestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  requestedBy: z.string().trim().min(2).max(120),
  remarks: optionalDemandText(2000),
  sourceRequestNumber: optionalDemandText(120),
  designation: optionalDemandText(120),
  deliveryServiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  locationDepartment: optionalDemandText(240),
  approvalProgress: z.preprocess(
    (value) => typeof value === "string" ? value : "",
    z.string()
      .regex(/^[0-5]$/, "Select Approval progress before confirming.")
      .transform(Number)
  ),
  approvalHistory: z.array(z.object({
    approverName: z.string().trim().min(1).max(120),
    approverRole: z.string().trim().min(1).max(120),
    status: z.string().trim().min(1).max(40),
    dateTime: z.string().trim().max(120),
    approvalRemarks: z.string().trim().max(500).optional().or(z.literal("")),
    updateRemarks: z.string().trim().max(500).optional().or(z.literal("")),
  })).max(20).default([]),
  items: z.array(z.object({
    itemName: z.string().trim().min(2).max(300),
    quantity: positiveQuantity,
    unit: unitOfMeasure,
    estimatedCost: nonNegativeAmount.optional().or(z.literal("")),
    budgetHead: optionalDemandText(160),
    availableBudget: optionalDemandText(160),
    budgetType: optionalDemandText(120),
  })).min(1).max(100),
});

export const retryStoreDemandPdfExtractionSchema = z.string().uuid();
export const cancelStoreDemandImportSchema = z.string().uuid();

export const createStoreIssueSchema = z.object({
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departmentId: z.string().uuid().optional(),
  requestId: z.string().uuid().optional(),
  requestItemId: z.string().uuid().optional(),
  issuedTo: z.string().trim().min(2).max(120),
  remarks: z.string().trim().max(500).optional(),
  inventoryItemId: z.string().uuid(),
  quantity: positiveQuantity,
  unit: unitOfMeasure,
});
