import { createSupabaseServerClient } from "@/server/supabase/server";

export interface DepartmentItem {
  id: string;
  name: string;
  code: string | null;
  isActive: boolean;
}

export interface CostCenterItem {
  id: string;
  code: string;
  name: string;
  departmentId: string | null;
  departmentName: string | null;
  isActive: boolean;
}

export interface LocationItem {
  id: string;
  name: string;
  area: string | null;
  isActive: boolean;
}

export interface VendorItem {
  id: string;
  name: string;
  contactInfo: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface ControlledListsData {
  departments: DepartmentItem[];
  costCenters: CostCenterItem[];
  locations: LocationItem[];
  vendors: VendorItem[];
  error: string | null;
}

/**
 * Fetches all 4 shared controlled lists under the signed-in user's JWT (RLS enforced).
 */
export async function getControlledLists(): Promise<ControlledListsData> {
  const supabase = await createSupabaseServerClient();

  const [deptRes, ccRes, locRes, vendorRes] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name, code, is_active")
      .order("is_active", { ascending: false })
      .order("name", { ascending: true })
      .returns<
        Array<{ id: string; name: string; code: string | null; is_active: boolean }>
      >(),
    supabase
      .from("cost_centers")
      .select("id, code, name, department_id, is_active")
      .order("is_active", { ascending: false })
      .order("code", { ascending: true })
      .returns<
        Array<{
          id: string;
          code: string;
          name: string;
          department_id: string | null;
          is_active: boolean;
        }>
      >(),
    supabase
      .from("locations")
      .select("id, name, area, is_active")
      .order("is_active", { ascending: false })
      .order("name", { ascending: true })
      .returns<
        Array<{ id: string; name: string; area: string | null; is_active: boolean }>
      >(),
    supabase
      .from("vendors")
      .select("id, name, contact_info, notes, is_active")
      .order("is_active", { ascending: false })
      .order("name", { ascending: true })
      .returns<
        Array<{
          id: string;
          name: string;
          contact_info: string | null;
          notes: string | null;
          is_active: boolean;
        }>
      >(),
  ]);

  if (deptRes.error || ccRes.error || locRes.error || vendorRes.error) {
    return {
      departments: [],
      costCenters: [],
      locations: [],
      vendors: [],
      error: "Could not load one or more shared lists. Please refresh and try again.",
    };
  }

  const departments: DepartmentItem[] = (deptRes.data ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    isActive: d.is_active,
  }));

  const deptNameById = new Map<string, string>();
  for (const d of departments) {
    deptNameById.set(d.id, d.name);
  }

  const costCenters: CostCenterItem[] = (ccRes.data ?? []).map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    departmentId: c.department_id,
    departmentName: c.department_id
      ? (deptNameById.get(c.department_id) ?? null)
      : null,
    isActive: c.is_active,
  }));

  const locations: LocationItem[] = (locRes.data ?? []).map((l) => ({
    id: l.id,
    name: l.name,
    area: l.area,
    isActive: l.is_active,
  }));

  const vendors: VendorItem[] = (vendorRes.data ?? []).map((v) => ({
    id: v.id,
    name: v.name,
    contactInfo: v.contact_info,
    notes: v.notes,
    isActive: v.is_active,
  }));

  return {
    departments,
    costCenters,
    locations,
    vendors,
    error: null,
  };
}
