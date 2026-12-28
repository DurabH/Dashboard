import { z } from "zod";

export const DISPATCH_ITEM_TYPES = [
  "letter",
  "envelope",
  "parcel",
  "other",
] as const;
export type DispatchItemType = (typeof DISPATCH_ITEM_TYPES)[number];
export type DispatchHandoffStatus = "pending" | "delivered";

const recordDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.");
const itemType = z.enum(DISPATCH_ITEM_TYPES);
const optionalText = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(""));
const requiredText = (max: number) =>
  z.string().trim().min(2).max(max);

export const createIncomingDispatchSchema = z.object({
  itemType,
  trackingNumber: optionalText(120),
  recordDate,
  sender: requiredText(160),
  recipient: requiredText(160),
  departmentId: z.string().uuid().optional().or(z.literal("")),
});

export const createOutgoingDispatchSchema = z.object({
  itemType,
  trackingNumber: optionalText(120),
  recordDate,
  sender: requiredText(160),
  recipient: requiredText(160),
  city: optionalText(120),
  departmentId: z.string().uuid().optional().or(z.literal("")),
  paymentDetails: optionalText(500),
});

export const confirmIncomingDispatchDeliverySchema = z.object({
  recordId: z.string().uuid(),
  deliveredTo: requiredText(160),
  handoffDate: recordDate,
  signature: optionalText(200),
});

export const confirmOutgoingDispatchReceiptSchema = z.object({
  recordId: z.string().uuid(),
  receivedBy: requiredText(160),
  receiptDate: recordDate,
});
