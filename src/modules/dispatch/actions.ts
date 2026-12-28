"use server";

import { revalidatePath } from "next/cache";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseServerClient } from "@/server/supabase/server";
import {
  confirmIncomingDispatchDeliverySchema,
  confirmOutgoingDispatchReceiptSchema,
  createIncomingDispatchSchema,
  createOutgoingDispatchSchema,
} from "@/modules/dispatch/schema";

export interface DispatchActionState {
  ok: boolean;
  message: string;
}

function canWriteDispatch(role: string, assignedModule: string | null): boolean {
  return (
    role === "developer" ||
    (role === "employee" && assignedModule === "dispatch")
  );
}

function optional(value: FormDataEntryValue | null): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function getCreateErrorMessage(
  errorCode: string | undefined,
  direction: "incoming" | "outgoing"
): string {
  if (errorCode === "23505") {
    return "This tracking number is already used by another Dispatch record.";
  }
  return `Could not save the ${direction} record.`;
}

export async function createIncomingDispatchAction(
  _previous: DispatchActionState,
  formData: FormData
): Promise<DispatchActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteDispatch(actor.role, actor.assignedModule)) {
    return { ok: false, message: "You have read-only access to Dispatch." };
  }

  const parsed = createIncomingDispatchSchema.safeParse({
    itemType: formData.get("itemType"),
    trackingNumber: optional(formData.get("trackingNumber")),
    recordDate: formData.get("recordDate"),
    sender: formData.get("sender"),
    recipient: formData.get("recipient"),
    departmentId: optional(formData.get("departmentId")),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid incoming record.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("dispatch_records")
    .insert({
      direction: "incoming",
      item_type: parsed.data.itemType,
      tracking_number: parsed.data.trackingNumber || null,
      record_date: parsed.data.recordDate,
      sender: parsed.data.sender,
      recipient: parsed.data.recipient,
      department_id: parsed.data.departmentId || null,
      signature: null,
      handoff_status: "pending",
      created_by: actor.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: getCreateErrorMessage(error?.code, "incoming"),
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "dispatch_incoming_record_created",
    entityType: "dispatch_records",
    entityId: data.id,
    newValue: {
      direction: "incoming",
      item_type: parsed.data.itemType,
      tracking_number: parsed.data.trackingNumber || null,
      record_date: parsed.data.recordDate,
      recipient: parsed.data.recipient,
      handoff_status: "pending",
    },
  });

  revalidatePath("/dispatch");
  return { ok: true, message: "Incoming record saved as pending handoff." };
}

export async function createOutgoingDispatchAction(
  _previous: DispatchActionState,
  formData: FormData
): Promise<DispatchActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteDispatch(actor.role, actor.assignedModule)) {
    return { ok: false, message: "You have read-only access to Dispatch." };
  }

  const parsed = createOutgoingDispatchSchema.safeParse({
    itemType: formData.get("itemType"),
    trackingNumber: optional(formData.get("trackingNumber")),
    recordDate: formData.get("recordDate"),
    sender: formData.get("sender"),
    recipient: formData.get("recipient"),
    city: optional(formData.get("city")),
    departmentId: optional(formData.get("departmentId")),
    paymentDetails: optional(formData.get("paymentDetails")),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid outgoing record.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("dispatch_records")
    .insert({
      direction: "outgoing",
      item_type: parsed.data.itemType,
      tracking_number: parsed.data.trackingNumber || null,
      record_date: parsed.data.recordDate,
      sender: parsed.data.sender,
      recipient: parsed.data.recipient,
      city: parsed.data.city || null,
      department_id: parsed.data.departmentId || null,
      received_by: null,
      delivery_date: null,
      payment_details: parsed.data.paymentDetails || null,
      created_by: actor.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: getCreateErrorMessage(error?.code, "outgoing"),
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "dispatch_outgoing_record_created",
    entityType: "dispatch_records",
    entityId: data.id,
    newValue: {
      direction: "outgoing",
      item_type: parsed.data.itemType,
      tracking_number: parsed.data.trackingNumber || null,
      record_date: parsed.data.recordDate,
      recipient: parsed.data.recipient,
      received_by: null,
      delivery_date: null,
    },
  });

  revalidatePath("/dispatch");
  return { ok: true, message: "Outgoing record saved." };
}

export async function confirmOutgoingDispatchReceiptAction(input: {
  recordId: string;
  receivedBy: string;
  receiptDate: string;
}): Promise<DispatchActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteDispatch(actor.role, actor.assignedModule)) {
    return { ok: false, message: "You have read-only access to Dispatch." };
  }

  const parsed = confirmOutgoingDispatchReceiptSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid receipt confirmation.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: record, error: loadError } = await supabase
    .from("dispatch_records")
    .select("id, direction, received_by, delivery_date")
    .eq("id", parsed.data.recordId)
    .maybeSingle();

  if (loadError) {
    return { ok: false, message: "Could not load the outgoing record." };
  }
  if (!record || record.direction !== "outgoing") {
    return { ok: false, message: "Outgoing record not found." };
  }
  if (record.received_by !== null || record.delivery_date !== null) {
    return { ok: false, message: "This outgoing record is no longer pending receipt." };
  }

  const { data: updated, error } = await supabase
    .from("dispatch_records")
    .update({
      received_by: parsed.data.receivedBy,
      delivery_date: parsed.data.receiptDate,
    })
    .eq("id", record.id)
    .eq("direction", "outgoing")
    .is("received_by", null)
    .is("delivery_date", null)
    .select("id")
    .maybeSingle();

  if (error || !updated) {
    return {
      ok: false,
      message: "Could not confirm receipt. Refresh and check the record status.",
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "dispatch_outgoing_record_received",
    entityType: "dispatch_records",
    entityId: record.id,
    oldValue: { received_by: null, delivery_date: null },
    newValue: {
      received_by: parsed.data.receivedBy,
      delivery_date: parsed.data.receiptDate,
    },
  });

  revalidatePath("/dispatch");
  return {
    ok: true,
    message: `Receipt by ${parsed.data.receivedBy} confirmed.`,
  };
}

export async function confirmIncomingDispatchDeliveryAction(input: {
  recordId: string;
  deliveredTo: string;
  handoffDate: string;
  signature?: string;
}): Promise<DispatchActionState> {
  const actor = await getActiveProfile();
  if (!actor || !canWriteDispatch(actor.role, actor.assignedModule)) {
    return { ok: false, message: "You have read-only access to Dispatch." };
  }

  const parsed = confirmIncomingDispatchDeliverySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid delivery confirmation.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: record, error: loadError } = await supabase
    .from("dispatch_records")
    .select("id, direction, handoff_status, recipient, signature")
    .eq("id", parsed.data.recordId)
    .maybeSingle();

  if (loadError) {
    return { ok: false, message: "Could not load the incoming record." };
  }
  if (!record || record.direction !== "incoming") {
    return { ok: false, message: "Incoming record not found." };
  }
  if (record.handoff_status !== "pending") {
    return { ok: false, message: "This record is no longer pending handoff." };
  }

  const signature = parsed.data.signature || record.signature || null;
  const { data: updated, error } = await supabase
    .from("dispatch_records")
    .update({
      handoff_status: "delivered",
      delivered_to: parsed.data.deliveredTo,
      handoff_date: parsed.data.handoffDate,
      signature,
    })
    .eq("id", record.id)
    .eq("direction", "incoming")
    .eq("handoff_status", "pending")
    .select("id")
    .maybeSingle();

  if (error || !updated) {
    return {
      ok: false,
      message: "Could not confirm delivery. Refresh and check the record status.",
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: "dispatch_incoming_record_delivered",
    entityType: "dispatch_records",
    entityId: record.id,
    oldValue: {
      handoff_status: "pending",
      signature: record.signature,
    },
    newValue: {
      handoff_status: "delivered",
      delivered_to: parsed.data.deliveredTo,
      handoff_date: parsed.data.handoffDate,
      signature,
    },
  });

  revalidatePath("/dispatch");
  return {
    ok: true,
    message: `Delivery to ${parsed.data.deliveredTo} confirmed.`,
  };
}
