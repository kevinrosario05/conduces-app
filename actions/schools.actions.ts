"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/services/profiles.service";
import { permissions } from "@/lib/permissions";
import { schoolSchema, importSchoolRowSchema } from "@/lib/validators";
import * as schoolsService from "@/services/schools.service";
import { logAction } from "@/services/audit-log.service";
import { AUDIT_ACTIONS } from "@/lib/audit-actions";
import type { ActionResult, SchoolSearchResult } from "@/types";

/** Búsqueda del selector inteligente de centro (código, nombre o director).
 *  `excludeIds` permite ocultar centros ya seleccionados en el multi-select. */
export async function searchSchoolsAction(
  term: string,
  excludeIds: string[] = [],
): Promise<SchoolSearchResult[]> {
  const supabase = await createClient();
  return schoolsService.searchSchools(supabase, term, 8, excludeIds);
}

/** Autocompletado exacto cuando el usuario termina de escribir un código completo. */
export async function getSchoolByCodeAction(code: string): Promise<SchoolSearchResult | null> {
  const supabase = await createClient();
  return schoolsService.getSchoolByCode(supabase, code);
}

export async function createSchoolAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canManageSchools(profile.role)) {
    return { success: false, message: "No tiene permiso para crear centros escolares." };
  }

  const raw = {
    code: formData.get("code"),
    name: formData.get("name"),
    director: formData.get("director"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    province: formData.get("province"),
    municipality: formData.get("municipality"),
    regionalDistrict: formData.get("regionalDistrict"),
    defaultRations: formData.get("defaultRations"),
    active: formData.get("active") === "on" || formData.get("active") === "true",
  };

  const parsed = schoolSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, message: "Revise los datos del formulario.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const exists = await schoolsService.codeExists(supabase, parsed.data.code);
  if (exists) {
    return {
      success: false,
      message: `⚠️ Ya existe un centro con el código ${parsed.data.code}.`,
      fieldErrors: { code: ["Este código ya está en uso"] },
    };
  }

  const { data, error } = await schoolsService.createSchool(
    supabase,
    { ...parsed.data, director: parsed.data.director ?? null, phone: parsed.data.phone ?? null, address: parsed.data.address ?? null, province: parsed.data.province ?? null, municipality: parsed.data.municipality ?? null, regionalDistrict: parsed.data.regionalDistrict ?? null },
    profile.id,
  );

  if (error || !data) {
    return { success: false, message: "❌ No fue posible guardar el centro escolar." };
  }

  await logAction(supabase, { userId: profile.id, action: AUDIT_ACTIONS.SCHOOL_CREATED, entityType: "school", entityId: data.id, metadata: { code: data.code, name: data.name } });

  revalidatePath("/centros");
  return { success: true, message: "✅ Centro escolar guardado correctamente.", data: { id: data.id } };
}

export async function updateSchoolAction(id: string, formData: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canManageSchools(profile.role)) {
    return { success: false, message: "No tiene permiso para editar centros escolares." };
  }

  const raw = {
    code: formData.get("code"),
    name: formData.get("name"),
    director: formData.get("director"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    province: formData.get("province"),
    municipality: formData.get("municipality"),
    regionalDistrict: formData.get("regionalDistrict"),
    defaultRations: formData.get("defaultRations"),
    active: formData.get("active") === "on" || formData.get("active") === "true",
  };

  const parsed = schoolSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, message: "Revise los datos del formulario.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const exists = await schoolsService.codeExists(supabase, parsed.data.code, id);
  if (exists) {
    return {
      success: false,
      message: `⚠️ Ya existe otro centro con el código ${parsed.data.code}.`,
      fieldErrors: { code: ["Este código ya está en uso"] },
    };
  }

  const { error } = await schoolsService.updateSchool(supabase, id, {
    ...parsed.data,
    director: parsed.data.director ?? null,
    phone: parsed.data.phone ?? null,
    address: parsed.data.address ?? null,
    province: parsed.data.province ?? null,
    municipality: parsed.data.municipality ?? null,
    regionalDistrict: parsed.data.regionalDistrict ?? null,
  });

  if (error) {
    return { success: false, message: "❌ No fue posible actualizar el centro escolar." };
  }

  await logAction(supabase, { userId: profile.id, action: AUDIT_ACTIONS.SCHOOL_UPDATED, entityType: "school", entityId: id });

  revalidatePath("/centros");
  return { success: true, message: "✅ Centro escolar actualizado correctamente." };
}

export async function setSchoolActiveAction(id: string, active: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canManageSchools(profile.role)) {
    return { success: false, message: "No tiene permiso para esta acción." };
  }

  const { error } = await schoolsService.setSchoolActive(supabase, id, active);
  if (error) {
    return { success: false, message: "❌ No fue posible actualizar el estado del centro." };
  }

  await logAction(supabase, {
    userId: profile.id,
    action: active ? AUDIT_ACTIONS.SCHOOL_ACTIVATED : AUDIT_ACTIONS.SCHOOL_DEACTIVATED,
    entityType: "school",
    entityId: id,
  });

  revalidatePath("/centros");
  return { success: true, message: active ? "Centro reactivado." : "Centro desactivado." };
}

export interface ImportPreviewRow {
  rowNumber: number;
  code: string;
  name: string;
  director: string;
  phone: string;
  address: string;
  province: string;
  municipality: string;
  regionalDistrict: string;
  defaultRations: string;
}

export async function importSchoolsAction(rows: ImportPreviewRow[]): Promise<ActionResult<{ inserted: number; skipped: { rowNumber: number; code: string; reason: string }[] }>> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canImportSchools(profile.role)) {
    return { success: false, message: "No tiene permiso para importar centros escolares." };
  }

  const validRows = [];
  for (const row of rows) {
    const parsed = importSchoolRowSchema.safeParse(row);
    if (!parsed.success) continue;
    validRows.push({
      rowNumber: row.rowNumber,
      code: parsed.data.code,
      name: parsed.data.name,
      director: parsed.data.director || null,
      phone: parsed.data.phone || null,
      address: parsed.data.address || null,
      province: parsed.data.province || null,
      municipality: parsed.data.municipality || null,
      regionalDistrict: parsed.data.regionalDistrict || null,
      defaultRations: parsed.data.defaultRations,
      active: true,
    });
  }

  if (validRows.length === 0) {
    return { success: false, message: "No hay filas válidas para importar." };
  }

  const result = await schoolsService.importSchools(supabase, validRows, profile.id);

  await logAction(supabase, {
    userId: profile.id,
    action: AUDIT_ACTIONS.SCHOOL_IMPORTED,
    entityType: "school",
    metadata: { inserted: result.inserted, skipped: result.skipped.length },
  });

  revalidatePath("/centros");
  return {
    success: true,
    message: `✅ Se importaron ${result.inserted} centros. ${result.skipped.length} omitidos.`,
    data: result,
  };
}
