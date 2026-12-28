"use server";

import { revalidatePath } from "next/cache";
import { getActiveProfile } from "@/server/auth/guards";
import { writeAuditLog } from "@/server/audit/log";
import { createSupabaseServerClient } from "@/server/supabase/server";
import {
  confirmIncomingDispatchDeliverySchema,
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
    trackingNumber: formData.get("trackingNumber"),
    recordDate: formData.get("recordDate"),
    sender: formData.get("sender"),
    recipient: formData.get("recipient"),
    departmentId: optional(formData.get("departmentId")),
    signature: optional(formData.get("signature")),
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
      tracking_number: parsed.data.trackingNumber,
      record_date: parsed.data.recordDate,
      sender: parsed.data.sender,
      recipient: parsed.data.recipient,
      department_id: parsed.data.departmentId || null,
      signature: parsed.data.signature || null,
      handoff_status: "pending",
      created_by: actor.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, message: "Could not save the incoming record." };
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
      tracking_number: parsed.data.trackingNumber,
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
    receivedBy: optional(formData.get("receivedBy")),
    deliveryDate: optional(formData.get("deliveryDate")),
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
      received_by: parsed.data.receivedBy || null,
      delivery_date: parsed.data.deliveryDate || null,
      payment_details: parsed.data.paymentDetails || null,
      created_by: actor.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, message: "Could not save the outgoing record." };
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
      delivery_date: parsed.data.deliveryDate || null,
    },
  });

  revalidatePath("/dispatch");
  return { ok: true, message: "Outgoing record saved." };
}

export async function confirmIncomingDispatchDeliveryAction(input: {
  recordId: string;
  deliveredTo: string;
  handoffDate: string;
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
    .select("id, direction, handoff_status, recipient")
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

  const { data: updated, error } = await supabase
    .from("dispatch_records")
    .update({
      handoff_status: "delivered",
      delivered_to: parsed.data.deliveredTo,
      handoff_date: parsed.data.handoffDate,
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
    oldValue: { handoff_status: "pending" },
    newValue: {
      handoff_status: "delivered",
      delivered_to: parsed.data.deliveredTo,
      handoff_date: parsed.data.handoffDate,
    },
  });

  revalidatePath("/dispatch");
  return {
    ok: true,
    message: `Delivery to ${parsed.data.deliveredTo} confirmed.`,
  };
}
