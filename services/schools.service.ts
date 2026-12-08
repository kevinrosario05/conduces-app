import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { PaginatedResult, School, SchoolSearchResult } from "@/types";

type Client = SupabaseClient<Database>;

export interface SchoolsListFilters {
  query?: string;
  status?: "active" | "inactive" | "all";
  page?: number;
  pageSize?: number;
}

export async function getSchools(supabase: Client, filters: SchoolsListFilters = {}): Promise<PaginatedResult<School>> {
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase.from("schools").select("*", { count: "exact" }).order("code", { ascending: true }).range(from, to);

  if (filters.status === "active") {
    query = query.eq("active", true);
  } else if (filters.status === "inactive") {
    query = query.eq("active", false);
  }

  const q = filters.query?.trim();
  if (q) {
    const escaped = q.replace(/[%_]/g, (m) => `\\${m}`);
    query = query.or(`code.ilike.%${escaped}%,name.ilike.%${escaped}%,director.ilike.%${escaped}%`);
  }

  const { data, error, count } = await query;

  if (error) {
    console.error("getSchools error", error.message);
    return { rows: [], count: 0, page, pageSize };
  }

  return { rows: data ?? [], count: count ?? 0, page, pageSize };
}

/** Búsqueda rápida para el selector inteligente de centro (Nuevo Conduce / Registro Rápido).
 *  Si `term` está vacío, devuelve los primeros N centros activos ordenados por código, para que
 *  el usuario vea opciones al abrir el combobox sin tener que teclear. `excludeIds` filtra
 *  centros ya seleccionados (multi-select) a nivel de query para no desperdiciar el límite. */
export async function searchSchools(
  supabase: Client,
  term: string,
  limit = 8,
  excludeIds: string[] = [],
): Promise<SchoolSearchResult[]> {
  const trimmed = term.trim();

  let query = supabase
    .from("schools")
    .select("id, code, name, director, phone, address, province, municipality, regional_district, default_rations")
    .eq("active", true)
    .order("code", { ascending: true })
    .limit(limit);

  if (trimmed) {
    const escaped = trimmed.replace(/[%_]/g, (m) => `\\${m}`);
    query = query.or(`code.ilike.%${escaped}%,name.ilike.%${escaped}%,director.ilike.%${escaped}%`);
  }

  if (excludeIds.length > 0) {
    query = query.not("id", "in", `(${excludeIds.join(",")})`);
  }

  const { data, error } = await query;

  if (error) {
    console.error("searchSchools error", error.message);
    return [];
  }

  return data ?? [];
}

/** Búsqueda por código exacto (autocompletado al escribir el código completo). */
export async function getSchoolByCode(supabase: Client, code: string): Promise<SchoolSearchResult | null> {
  const trimmed = code.trim();
  if (!trimmed) return null;

  const { data, error } = await supabase
    .from("schools")
    .select("id, code, name, director, phone, address, province, municipality, regional_district, default_rations")
    .eq("code", trimmed)
    .eq("active", true)
    .maybeSingle();

  if (error) {
    console.error("getSchoolByCode error", error.message);
    return null;
  }

  return data;
}

export async function getSchoolById(supabase: Client, id: string): Promise<School | null> {
  const { data, error } = await supabase.from("schools").select("*").eq("id", id).maybeSingle();
  if (error) {
    console.error("getSchoolById error", error.message);
    return null;
  }
  return data;
}

export async function codeExists(supabase: Client, code: string, excludeId?: string): Promise<boolean> {
  let query = supabase.from("schools").select("id", { count: "exact", head: true }).eq("code", code.trim());
  if (excludeId) {
    query = query.neq("id", excludeId);
  }
  const { count, error } = await query;
  if (error) {
    console.error("codeExists error", error.message);
    return false;
  }
  return (count ?? 0) > 0;
}

export interface SchoolInput {
  code: string;
  name: string;
  director: string | null;
  phone: string | null;
  address: string | null;
  province: string | null;
  municipality: string | null;
  regionalDistrict: string | null;
  defaultRations: number | null;
  active: boolean;
}

export async function createSchool(supabase: Client, values: SchoolInput, userId: string | null) {
  return supabase
    .from("schools")
    .insert({
      code: values.code,
      name: values.name,
      director: values.director || null,
      phone: values.phone || null,
      address: values.address || null,
      province: values.province || null,
      municipality: values.municipality || null,
      regional_district: values.regionalDistrict || null,
      default_rations: values.defaultRations,
      active: values.active,
      created_by: userId,
    })
    .select("*")
    .single();
}

export async function updateSchool(supabase: Client, id: string, values: SchoolInput) {
  return supabase
    .from("schools")
    .update({
      code: values.code,
      name: values.name,
      director: values.director || null,
      phone: values.phone || null,
      address: values.address || null,
      province: values.province || null,
      municipality: values.municipality || null,
      regional_district: values.regionalDistrict || null,
      default_rations: values.defaultRations,
      active: values.active,
    })
    .eq("id", id)
    .select("*")
    .single();
}

export async function setSchoolActive(supabase: Client, id: string, active: boolean) {
  return supabase.from("schools").update({ active }).eq("id", id).select("*").single();
}

export interface SchoolImportRow extends SchoolInput {
  rowNumber: number;
}

export interface ImportSchoolsResult {
  inserted: number;
  skipped: { rowNumber: number; code: string; reason: string }[];
}

/**
 * Importa centros desde CSV/XLSX. Los códigos ya existentes en base de datos
 * se omiten (se listan como "skipped") en lugar de sobreescribir información:
 * así se evita duplicar centros por error. El usuario ve el detalle exacto
 * de qué se importó y qué no.
 */
export async function importSchools(
  supabase: Client,
  rows: SchoolImportRow[],
  userId: string | null,
): Promise<ImportSchoolsResult> {
  const result: ImportSchoolsResult = { inserted: 0, skipped: [] };

  for (const row of rows) {
    const exists = await codeExists(supabase, row.code);
    if (exists) {
      result.skipped.push({ rowNumber: row.rowNumber, code: row.code, reason: "El código ya existe" });
      continue;
    }

    const { error } = await createSchool(supabase, row, userId);
    if (error) {
      result.skipped.push({ rowNumber: row.rowNumber, code: row.code, reason: error.message });
      continue;
    }

    result.inserted += 1;
  }

  return result;
}
