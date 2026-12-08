import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/types/database.types";
import type { DeliveryNote, DeliveryNoteWithSchool, DeliveryNotesFilters, PaginatedResult } from "@/types";

type Client = SupabaseClient<Database>;

const SELECT_WITH_SCHOOL = "*, schools ( id, code, name, active )";

export async function getDeliveryNotes(
  supabase: Client,
  filters: DeliveryNotesFilters = {},
): Promise<PaginatedResult<DeliveryNoteWithSchool>> {
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const sortBy = filters.sortBy ?? "date";
  const sortDir = filters.sortDir ?? "desc";

  // `estimated` evita el COUNT(*) sincrónico que corre Postgres por cada filtro:
  // usa estadísticas del planner (basadas en ANALYZE) para la paginación. En listas
  // de miles de filas la diferencia es grande; con decenas se comporta igual que exact.
  let query = supabase
    .from("delivery_notes")
    .select(SELECT_WITH_SCHOOL, { count: "estimated" })
    .order(sortBy, { ascending: sortDir === "asc" })
    .order("delivery_number", { ascending: sortDir === "asc" })
    .range(from, to);

  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters.dateFrom) {
    query = query.gte("date", filters.dateFrom);
  }
  if (filters.dateTo) {
    query = query.lte("date", filters.dateTo);
  }
  if (filters.code) {
    query = query.ilike("school_code_snapshot", `%${filters.code.trim()}%`);
  }
  if (filters.schoolName) {
    query = query.ilike("school_name_snapshot", `%${filters.schoolName.trim()}%`);
  }
  if (filters.schoolId) {
    query = query.eq("school_id", filters.schoolId);
  }
  if (filters.deliveryNumber) {
    query = query.ilike("delivery_number", `%${filters.deliveryNumber.trim()}%`);
  }
  if (filters.query) {
    const escaped = filters.query.trim().replace(/[%_]/g, (m) => `\\${m}`);
    query = query.or(
      `delivery_number.ilike.%${escaped}%,school_code_snapshot.ilike.%${escaped}%,school_name_snapshot.ilike.%${escaped}%`,
    );
  }

  const { data, error, count } = await query;

  if (error) {
    console.error("getDeliveryNotes error", error.message);
    return { rows: [], count: 0, page, pageSize };
  }

  return { rows: (data as unknown as DeliveryNoteWithSchool[]) ?? [], count: count ?? 0, page, pageSize };
}

const EXPORT_ROW_CAP = 5000;

/** Todas las filas que coinciden con los filtros (sin paginar), para exportar a Excel/PDF. Con tope de seguridad. */
export async function getDeliveryNotesForExport(
  supabase: Client,
  filters: Omit<DeliveryNotesFilters, "page" | "pageSize">,
): Promise<DeliveryNoteWithSchool[]> {
  const { rows } = await getDeliveryNotes(supabase, { ...filters, page: 1, pageSize: EXPORT_ROW_CAP });
  return rows;
}

export async function getDeliveryNoteById(supabase: Client, id: string): Promise<DeliveryNoteWithSchool | null> {
  const { data, error } = await supabase.from("delivery_notes").select(SELECT_WITH_SCHOOL).eq("id", id).maybeSingle();

  if (error) {
    console.error("getDeliveryNoteById error", error.message);
    return null;
  }

  return data as unknown as DeliveryNoteWithSchool | null;
}

export async function getRecentDeliveryNotes(supabase: Client, limit = 10): Promise<DeliveryNoteWithSchool[]> {
  const { data, error } = await supabase
    .from("delivery_notes")
    .select(SELECT_WITH_SCHOOL)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("getRecentDeliveryNotes error", error.message);
    return [];
  }

  return (data as unknown as DeliveryNoteWithSchool[]) ?? [];
}

/** Numeración automática segura vía RPC (nextval en Postgres, sin condiciones de carrera). */
export async function getNextDeliveryNumber(supabase: Client): Promise<string | null> {
  const { data, error } = await supabase.rpc("next_delivery_number");
  if (error) {
    console.error("getNextDeliveryNumber error", error.message);
    return null;
  }
  return data;
}

/** Comprueba si el número sigue ocupado en esa fecha, incluso por un
 * conduce anulado. La eliminación definitiva libera el número; el índice
 * único de la base de datos sigue impidiendo duplicados concurrentes. */
export async function deliveryNumberExists(
  supabase: Client,
  date: string,
  deliveryNumber: string,
  excludeId?: string,
): Promise<boolean> {
  let query = supabase
    .from("delivery_notes")
    .select("id", { count: "exact", head: true })
    .eq("date", date)
    .eq("delivery_number", deliveryNumber.trim());

  if (excludeId) {
    query = query.neq("id", excludeId);
  }

  const { count, error } = await query;
  if (error) {
    console.error("deliveryNumberExists error", error.message);
    return false;
  }
  return (count ?? 0) > 0;
}

export interface DeliveryNoteInput {
  date: string;
  deliveryNumber: string;
  schoolId: string;
  rationQuantity: number;
  serviceType: string;
  menuId: string | null;
  productDescription: string | null;
  observations: string | null;
}

export async function createDeliveryNote(supabase: Client, values: DeliveryNoteInput, userId: string | null) {
  return supabase
    .from("delivery_notes")
    .insert({
      date: values.date,
      delivery_number: values.deliveryNumber.trim(),
      school_id: values.schoolId,
      ration_quantity: values.rationQuantity,
      service_type: values.serviceType,
      menu_id: values.menuId,
      product_description: values.productDescription || null,
      observations: values.observations || null,
      created_by: userId,
      updated_by: userId,
    })
    .select(SELECT_WITH_SCHOOL)
    .single();
}

export async function updateDeliveryNote(
  supabase: Client,
  id: string,
  values: DeliveryNoteInput,
  userId: string | null,
) {
  return supabase
    .from("delivery_notes")
    .update({
      date: values.date,
      delivery_number: values.deliveryNumber.trim(),
      school_id: values.schoolId,
      ration_quantity: values.rationQuantity,
      service_type: values.serviceType,
      menu_id: values.menuId,
      product_description: values.productDescription || null,
      observations: values.observations || null,
      updated_by: userId,
    })
    .eq("id", id)
    .select(SELECT_WITH_SCHOOL)
    .single();
}

export async function deleteDeliveryNote(
  supabase: Client,
  id: string,
  deliveryNumber: string,
  date: string,
  reason: string | null,
) {
  return supabase.rpc("delete_delivery_note", {
    p_id: id,
    p_delivery_number: deliveryNumber,
    p_date: date,
    p_reason: reason,
  });
}

/**
 * Reactiva un conduce anulado (solo admin — enforced también por RLS,
 * 0008). Limpia los campos de anulación para que la ficha refleje que ya
 * no está anulado; el historial de la anulación anterior queda en
 * audit_logs (acción DELIVERY_REACTIVATED), no en la fila misma.
 */
export async function reactivateDeliveryNote(supabase: Client, id: string, userId: string | null) {
  return supabase
    .from("delivery_notes")
    .update({
      status: "active",
      cancelled_at: null,
      cancelled_by: null,
      cancel_reason: null,
      updated_by: userId,
    })
    .eq("id", id)
    .select(SELECT_WITH_SCHOOL)
    .single();
}

export interface BatchRow {
  delivery_number: string;
  date: string;
  school_id: string;
  ration_quantity: number;
  service_type: string;
  menu_id: string | null;
  product_description: string | null;
  observations: string | null;
}

export interface BatchResult {
  insertedCount: number;
  ids: string[];
}

/**
 * Guardado atómico del Registro Rápido: si cualquier fila falla, la función
 * de Postgres revierte todo (ver create_delivery_notes_batch en 0002).
 * Nunca deja registros a medias.
 */
export async function createDeliveryNotesBatch(
  supabase: Client,
  rows: BatchRow[],
): Promise<{ data: BatchResult | null; error: string | null }> {
  const { data, error } = await supabase.rpc("create_delivery_notes_batch", {
    payload: rows as unknown as Json,
  });

  if (error) {
    return { data: null, error: error.message };
  }

  const parsed = data as unknown as { inserted_count: number; ids: string[] };
  return { data: { insertedCount: parsed.inserted_count, ids: parsed.ids }, error: null };
}

export type { DeliveryNote };
