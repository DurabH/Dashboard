import { createSupabaseServerClient } from "@/server/supabase/server";
import type {
  DispatchHandoffStatus,
  DispatchItemType,
} from "@/modules/dispatch/schema";

export interface DispatchRecord {
  id: string;
  direction: "incoming" | "outgoing";
  itemType: DispatchItemType;
  trackingNumber: string | null;
  recordDate: string;
  sender: string;
  recipient: string;
  departmentName: string | null;
  city: string | null;
  receivedBy: string | null;
  deliveryDate: string | null;
  paymentDetails: string | null;
  signature: string | null;
  handoffStatus: DispatchHandoffStatus | null;
  deliveredTo: string | null;
  handoffDate: string | null;
}

export interface DispatchData {
  incoming: DispatchRecord[];
  outgoing: DispatchRecord[];
  departments: Array<{ id: string; name: string }>;
  error: string | null;
}

export async function getDispatchData(): Promise<DispatchData> {
  const supabase = await createSupabaseServerClient();
  const [recordsResult, departmentsResult] = await Promise.all([
    supabase
      .from("dispatch_records")
      .select(
        "id, direction, item_type, tracking_number, record_date, sender, recipient, department_id, city, received_by, delivery_date, payment_details, signature, handoff_status, delivered_to, handoff_date"
      )
      .order("record_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("departments").select("id, name").order("name"),
  ]);

  if (recordsResult.error) {
    return {
      incoming: [],
      outgoing: [],
      departments: [],
      error:
        "Could not load Dispatch records. Confirm migration 0011_dispatch_mail.sql has been run.",
    };
  }
  if (departmentsResult.error) {
    return {
      incoming: [],
      outgoing: [],
      departments: [],
      error: "Could not load departments for Dispatch records.",
    };
  }

  const departments = new Map(
    (departmentsResult.data ?? []).map((department) => [
      department.id,
      department.name,
    ])
  );
  const rows = recordsResult.data ?? [];
  const mappedRecords = rows.map((row): DispatchRecord | null => {
    if (
      (row.direction !== "incoming" && row.direction !== "outgoing") ||
      (row.item_type !== "letter" &&
        row.item_type !== "envelope" &&
        row.item_type !== "parcel" &&
        row.item_type !== "other")
    ) {
      return null;
    }

    const handoffStatus =
      row.handoff_status === "pending" || row.handoff_status === "delivered"
        ? row.handoff_status
        : null;
    if (
      (row.direction === "incoming" && handoffStatus === null) ||
      (row.direction === "outgoing" && row.handoff_status !== null) ||
      (row.handoff_status === "pending" &&
        (row.delivered_to !== null || row.handoff_date !== null)) ||
      (row.handoff_status === "delivered" &&
        (!row.delivered_to || !row.handoff_date)) ||
      (row.direction === "outgoing" &&
        ((row.received_by === null) !== (row.delivery_date === null) ||
          (row.received_by !== null && row.received_by.trim().length < 2)))
    ) {
      return null;
    }

    return {
      id: row.id,
      direction: row.direction,
      itemType: row.item_type,
      trackingNumber: row.tracking_number,
      recordDate: row.record_date,
      sender: row.sender,
      recipient: row.recipient,
      departmentName: row.department_id
        ? departments.get(row.department_id) ?? null
        : null,
      city: row.city,
      receivedBy: row.received_by,
      deliveryDate: row.delivery_date,
      paymentDetails: row.payment_details,
      signature: row.signature,
      handoffStatus,
      deliveredTo: row.delivered_to,
      handoffDate: row.handoff_date,
    };
  });

  if (mappedRecords.some((record) => record === null)) {
    return {
      incoming: [],
      outgoing: [],
      departments: departmentsResult.data ?? [],
      error: "Dispatch records contain invalid workflow data. Please contact an administrator.",
    };
  }
  const records = mappedRecords.filter(
    (record): record is DispatchRecord => record !== null
  );

  return {
    incoming: records.filter((record) => record.direction === "incoming"),
    outgoing: records.filter((record) => record.direction === "outgoing"),
    departments: departmentsResult.data ?? [],
    error: null,
  };
}
