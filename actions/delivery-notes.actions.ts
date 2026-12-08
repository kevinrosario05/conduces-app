"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/services/profiles.service";
import { permissions } from "@/lib/permissions";
import { deliveryNoteSchema, multiDeliveryNoteSchema, quickEntryBatchSchema } from "@/lib/validators";
import * as deliveryNotesService from "@/services/delivery-notes.service";
import { getClosedPeriodsSet } from "@/services/monthly-closing.service";
import { logAction } from "@/services/audit-log.service";
import { AUDIT_ACTIONS } from "@/lib/audit-actions";
import { translateSupabaseError } from "@/lib/db-errors";
import { MONTH_NAMES } from "@/lib/constants";
import { isDateInClosedPeriod, padDeliveryNumber } from "@/lib/utils";
import type { ActionResult, DeliveryNotesFilters, DeliveryNoteWithSchool } from "@/types";

/** Mensaje amistoso reutilizado por create/update cuando la fecha elegida cae en un período cerrado. */
function periodClosedMessage(dateIso: string): string {
  const [yearStr, monthStr] = dateIso.split("-");
  const monthName = MONTH_NAMES[Number(monthStr) - 1] ?? monthStr;
  return `⚠️ El período ${monthName} ${yearStr} está cerrado. Reabra el período antes de registrar conduces correspondientes a ese mes.`;
}

/** Trae todas las filas que coinciden con los filtros actuales (sin paginar) para exportar. */
export async function exportDeliveryNotesAction(
  filters: Omit<DeliveryNotesFilters, "page" | "pageSize">,
): Promise<DeliveryNoteWithSchool[]> {
  const supabase = await createClient();
  return deliveryNotesService.getDeliveryNotesForExport(supabase, filters);
}

export async function getNextDeliveryNumberAction(): Promise<string | null> {
  const supabase = await createClient();
  return deliveryNotesService.getNextDeliveryNumber(supabase);
}

export async function checkDuplicateNumberAction(date: string, deliveryNumber: string, excludeId?: string): Promise<boolean> {
  const supabase = await createClient();
  return deliveryNotesService.deliveryNumberExists(supabase, date, deliveryNumber, excludeId);
}

/** Usado por el formulario para avisar de inmediato (antes de guardar) si la fecha elegida ya está en un período cerrado. */
export async function checkPeriodClosedAction(date: string): Promise<boolean> {
  const supabase = await createClient();
  const closed = await getClosedPeriodsSet(supabase);
  return isDateInClosedPeriod(closed, date);
}

function parseDeliveryNoteForm(formData: FormData) {
  return deliveryNoteSchema.safeParse({
    date: formData.get("date"),
    deliveryNumber: formData.get("deliveryNumber"),
    numberMode: formData.get("numberMode") ?? "automatic",
    schoolId: formData.get("schoolId"),
    rationQuantity: formData.get("rationQuantity"),
    serviceType: formData.get("serviceType"),
    menuId: formData.get("menuId") || null,
    productDescription: formData.get("productDescription"),
    observations: formData.get("observations"),
  });
}

export async function createDeliveryNoteAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canCreateDeliveryNote(profile.role)) {
    return { success: false, message: "No tiene permiso para registrar conduces." };
  }

  const parsed = parseDeliveryNoteForm(formData);
  if (!parsed.success) {
    return { success: false, message: "Revise los datos del formulario.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  // Fase 26 V2: no permitir creación retroactiva en un período cerrado.
  // Esta comprobación es solo un aviso amistoso — el trigger de la base de
  // datos (0007) es quien realmente lo impide, incluso si esta se saltara.
  const closedPeriods = await getClosedPeriodsSet(supabase);
  if (isDateInClosedPeriod(closedPeriods, parsed.data.date)) {
    return {
      success: false,
      message: periodClosedMessage(parsed.data.date),
      fieldErrors: { date: ["El período de esta fecha está cerrado"] },
    };
  }

  const duplicate = await deliveryNotesService.deliveryNumberExists(supabase, parsed.data.date, parsed.data.deliveryNumber);
  if (duplicate) {
    return {
      success: false,
      message: `⚠️ Ya existe un conduce ${parsed.data.deliveryNumber} correspondiente al ${parsed.data.date}. Para reutilizar el número, un administrador debe eliminar definitivamente el conduce existente.`,
      fieldErrors: { deliveryNumber: ["Número de conduce ya utilizado en esta fecha"] },
    };
  }

  const { data, error } = await deliveryNotesService.createDeliveryNote(
    supabase,
    {
      date: parsed.data.date,
      deliveryNumber: parsed.data.deliveryNumber,
      schoolId: parsed.data.schoolId,
      rationQuantity: parsed.data.rationQuantity,
      serviceType: parsed.data.serviceType,
      menuId: parsed.data.menuId ?? null,
      productDescription: parsed.data.productDescription ?? null,
      observations: parsed.data.observations ?? null,
    },
    profile.id,
  );

  if (error || !data) {
    return { success: false, message: translateSupabaseError(error?.message) };
  }

  await logAction(supabase, {
    userId: profile.id,
    action: AUDIT_ACTIONS.DELIVERY_CREATED,
    entityType: "delivery_note",
    entityId: data.id,
    metadata: { delivery_number: data.delivery_number, date: data.date, school_code: data.school_code_snapshot },
  });

  revalidatePath("/conduces");
  revalidatePath("/dashboard");
  return { success: true, message: "✅ Conduce guardado correctamente.", data: { id: data.id } };
}

export async function updateDeliveryNoteAction(id: string, formData: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canEditDeliveryNote(profile.role)) {
    return { success: false, message: "No tiene permiso para editar conduces." };
  }

  const parsed = parseDeliveryNoteForm(formData);
  if (!parsed.success) {
    return { success: false, message: "Revise los datos del formulario.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  // Fase 27 V2: ni mover un conduce hacia un período cerrado, ni (vía el
  // trigger 0007, que compara también la fecha ANTERIOR) editar uno que ya
  // pertenece a un período cerrado.
  const closedPeriods = await getClosedPeriodsSet(supabase);
  if (isDateInClosedPeriod(closedPeriods, parsed.data.date)) {
    return {
      success: false,
      message: periodClosedMessage(parsed.data.date),
      fieldErrors: { date: ["El período de esta fecha está cerrado"] },
    };
  }

  const duplicate = await deliveryNotesService.deliveryNumberExists(supabase, parsed.data.date, parsed.data.deliveryNumber, id);
  if (duplicate) {
    return {
      success: false,
      message: `⚠️ Ya existe un conduce ${parsed.data.deliveryNumber} correspondiente al ${parsed.data.date}. Para reutilizar el número, un administrador debe eliminar definitivamente el conduce existente.`,
      fieldErrors: { deliveryNumber: ["Número de conduce ya utilizado en esta fecha"] },
    };
  }

  const { error } = await deliveryNotesService.updateDeliveryNote(
    supabase,
    id,
    {
      date: parsed.data.date,
      deliveryNumber: parsed.data.deliveryNumber,
      schoolId: parsed.data.schoolId,
      rationQuantity: parsed.data.rationQuantity,
      serviceType: parsed.data.serviceType,
      menuId: parsed.data.menuId ?? null,
      productDescription: parsed.data.productDescription ?? null,
      observations: parsed.data.observations ?? null,
    },
    profile.id,
  );

  if (error) {
    return { success: false, message: translateSupabaseError(error.message) };
  }

  await logAction(supabase, { userId: profile.id, action: AUDIT_ACTIONS.DELIVERY_UPDATED, entityType: "delivery_note", entityId: id });

  revalidatePath("/conduces");
  revalidatePath(`/conduces/${id}`);
  revalidatePath("/dashboard");
  return { success: true, message: "✅ Conduce actualizado correctamente." };
}

export async function deleteDeliveryNoteAction(id: string, deliveryNumber: string, date: string, reason: string): Promise<ActionResult> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canDeleteDeliveryNote(profile.role)) {
    return { success: false, message: "Solo un administrador puede eliminar conduces." };
  }

  const { data, error } = await deliveryNotesService.deleteDeliveryNote(supabase, id, deliveryNumber, date, reason || null);
  if (error) {
    if (error.code === "PGRST202") {
      return { success: false, message: "La eliminación definitiva aún no está habilitada. Contacte al administrador del sistema." };
    }
    return { success: false, message: translateSupabaseError(error.message) };
  }
  if (data !== true) {
    return { success: false, message: "No se pudo confirmar la eliminación. Actualice la lista antes de continuar." };
  }

  revalidatePath("/conduces");
  revalidatePath(`/conduces/${id}`);
  revalidatePath("/dashboard");
  revalidatePath("/reportes", "layout");
  revalidatePath("/configuracion");
  return { success: true, message: "Conduce eliminado definitivamente. Puede volver a usar su número en modo Manual." };
}

/** Reactivar un conduce anulado (solo admin — Fase 2/17 V2). Bloqueado también por RLS y por el trigger de período cerrado. */
export async function reactivateDeliveryNoteAction(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canReactivateDeliveryNote(profile.role)) {
    return { success: false, message: "Solo un administrador puede reactivar un conduce anulado." };
  }

  const { error } = await deliveryNotesService.reactivateDeliveryNote(supabase, id, profile.id);
  if (error) {
    return { success: false, message: translateSupabaseError(error.message) };
  }

  await logAction(supabase, { userId: profile.id, action: AUDIT_ACTIONS.DELIVERY_REACTIVATED, entityType: "delivery_note", entityId: id });

  revalidatePath("/conduces");
  revalidatePath(`/conduces/${id}`);
  revalidatePath("/dashboard");
  return { success: true, message: "✅ El conduce fue reactivado." };
}

export interface QuickEntryPayloadRow {
  deliveryNumber: string;
  code: string;
  schoolId: string;
  rationQuantity: string;
}

export async function createDeliveryNotesBatchAction(input: {
  date: string;
  serviceType: string;
  productDescription: string;
  rows: QuickEntryPayloadRow[];
}): Promise<ActionResult<{ insertedCount: number }>> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canCreateDeliveryNote(profile.role)) {
    return { success: false, message: "No tiene permiso para registrar conduces." };
  }

  const parsed = quickEntryBatchSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return { success: false, message: firstIssue ? firstIssue.message : "Revise los datos ingresados." };
  }

  // Fase 28 V2: validar ANTES de intentar insertar, para no dejar el lote a
  // medias ni dar un mensaje confuso. El RPC (0008) vuelve a validar esto
  // mismo de forma atómica del lado del servidor.
  const closedPeriods = await getClosedPeriodsSet(supabase);
  if (isDateInClosedPeriod(closedPeriods, parsed.data.date)) {
    return { success: false, message: `${periodClosedMessage(parsed.data.date)} No se guardó ningún conduce del lote.` };
  }

  const payload = parsed.data.rows.map((row) => ({
    delivery_number: row.deliveryNumber.trim(),
    date: parsed.data.date,
    school_id: row.schoolId,
    ration_quantity: row.rationQuantity,
    service_type: parsed.data.serviceType,
    menu_id: null,
    product_description: parsed.data.productDescription || null,
    observations: null,
  }));

  const { data, error } = await deliveryNotesService.createDeliveryNotesBatch(supabase, payload);

  if (error || !data) {
    return { success: false, message: translateSupabaseError(error, { batch: true }) };
  }

  await logAction(supabase, {
    userId: profile.id,
    action: AUDIT_ACTIONS.DELIVERY_CREATED_BATCH,
    entityType: "delivery_note",
    metadata: { count: data.insertedCount, date: parsed.data.date },
  });

  revalidatePath("/conduces");
  revalidatePath("/dashboard");
  return {
    success: true,
    message: `✅ Se guardaron ${data.insertedCount} conduces correctamente.`,
    data: { insertedCount: data.insertedCount },
  };
}

/**
 * Crea múltiples conduces desde el formulario Nuevo Conduce (multi-select de centros).
 * Reusa el RPC batch `create_delivery_notes_batch` — mismo contrato atómico (todo o nada),
 * misma validación de período cerrado a nivel DB. Resuelve N números consecutivos:
 * en modo automático, consumiendo la secuencia N-1 veces más (puede dejar gaps si otro
 * form corre en paralelo, igual que hoy); en modo manual, autoincrementando desde el primero.
 */
export async function createMultipleDeliveryNotesAction(input: {
  date: string;
  numberMode: "automatic" | "manual";
  firstDeliveryNumber: string;
  serviceType: string;
  menuId: string | null;
  productDescription: string;
  observations: string;
  schools: Array<{ schoolId: string; rationQuantity: number }>;
}): Promise<
  ActionResult<{ insertedCount: number; ids: string[]; deliveryNumbers: string[] }>
> {
  const supabase = await createClient();
  const profile = await getCurrentProfile(supabase);

  if (!profile || !permissions.canCreateDeliveryNote(profile.role)) {
    return { success: false, message: "No tiene permiso para registrar conduces." };
  }

  const parsed = multiDeliveryNoteSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return { success: false, message: firstIssue?.message ?? "Revise los datos del formulario." };
  }

  const uniqueSchoolIds = new Set(parsed.data.schools.map((s) => s.schoolId));
  if (uniqueSchoolIds.size !== parsed.data.schools.length) {
    return { success: false, message: "No puede seleccionar el mismo centro dos veces." };
  }

  // Aviso amistoso; el RPC vuelve a validar atómicamente.
  const closedPeriods = await getClosedPeriodsSet(supabase);
  if (isDateInClosedPeriod(closedPeriods, parsed.data.date)) {
    return {
      success: false,
      message: `${periodClosedMessage(parsed.data.date)} No se guardó ningún conduce.`,
    };
  }

  const total = parsed.data.schools.length;
  const deliveryNumbers: string[] = [parsed.data.firstDeliveryNumber.trim()];

  if (total > 1) {
    if (parsed.data.numberMode === "automatic") {
      for (let i = 1; i < total; i++) {
        const next = await deliveryNotesService.getNextDeliveryNumber(supabase);
        if (!next) {
          return {
            success: false,
            message: "No se pudo reservar la numeración automática. Intente de nuevo.",
          };
        }
        deliveryNumbers.push(next);
      }
    } else {
      // Autoincremento desde el primer número manual.
      for (let i = 1; i < total; i++) {
        const prev = deliveryNumbers[i - 1] as string;
        const match = prev.match(/^0*(\d+)$/);
        if (!match) {
          return {
            success: false,
            message: `No se puede autoincrementar un número no numérico (${prev}). Use modo Automático o ingrese numeración numérica.`,
          };
        }
        const nextNum = Number(match[1]) + 1;
        deliveryNumbers.push(padDeliveryNumber(nextNum, prev.length));
      }
    }
  }

  const rows = parsed.data.schools.map((s, i) => ({
    delivery_number: deliveryNumbers[i] as string,
    date: parsed.data.date,
    school_id: s.schoolId,
    ration_quantity: s.rationQuantity,
    service_type: parsed.data.serviceType,
    menu_id: parsed.data.menuId ?? null,
    product_description: parsed.data.productDescription || null,
    observations: parsed.data.observations || null,
  }));

  const { data, error } = await deliveryNotesService.createDeliveryNotesBatch(supabase, rows);

  if (error || !data) {
    return { success: false, message: translateSupabaseError(error, { batch: true }) };
  }

  await logAction(supabase, {
    userId: profile.id,
    action: AUDIT_ACTIONS.DELIVERY_CREATED_BATCH,
    entityType: "delivery_note",
    metadata: { count: data.insertedCount, date: parsed.data.date, source: "nuevo_conduce_multi" },
  });

  revalidatePath("/conduces");
  revalidatePath("/dashboard");

  return {
    success: true,
    message:
      data.insertedCount === 1
        ? "✅ Conduce guardado correctamente."
        : `✅ Se guardaron ${data.insertedCount} conduces correctamente.`,
    data: { insertedCount: data.insertedCount, ids: data.ids, deliveryNumbers },
  };
}
