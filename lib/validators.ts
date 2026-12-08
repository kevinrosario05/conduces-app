import { z } from "zod";
import { SERVICE_TYPES } from "./constants";

/** Código de centro: texto, nunca number, para conservar ceros iniciales (04600). */
export const schoolCodeSchema = z
  .string()
  .trim()
  .min(1, "El código es obligatorio")
  .max(20, "El código es demasiado largo")
  .regex(/^[A-Za-z0-9-]+$/, "El código solo puede contener letras, números y guiones");

export const schoolSchema = z.object({
  code: schoolCodeSchema,
  name: z.string().trim().min(1, "El nombre del centro es obligatorio").max(200),
  director: z.string().trim().max(200).optional().or(z.literal("")),
  phone: z.string().trim().max(50).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  province: z.string().trim().max(100).optional().or(z.literal("")),
  municipality: z.string().trim().max(100).optional().or(z.literal("")),
  regionalDistrict: z.string().trim().max(50).optional().or(z.literal("")),
  defaultRations: z
    .union([z.coerce.number().int().positive("Debe ser mayor que cero"), z.nan()])
    .optional()
    .transform((v) => (typeof v === "number" && !Number.isNaN(v) ? v : null)),
  active: z.boolean().default(true),
});

export type SchoolFormValues = z.infer<typeof schoolSchema>;

export const menuSchema = z.object({
  name: z.string().trim().min(1, "El nombre del menú es obligatorio").max(150),
  description: z.string().trim().min(1, "La descripción es obligatoria").max(2000),
  active: z.boolean().default(true),
});

export type MenuFormValues = z.infer<typeof menuSchema>;

const deliveryNumberSchema = z
  .string()
  .trim()
  .min(1, "El número de conduce es obligatorio")
  .max(20, "El número de conduce es demasiado largo")
  .regex(/^[A-Za-z0-9-]+$/, "Formato de número de conduce inválido");

export const deliveryNoteSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha obligatoria"),
  deliveryNumber: deliveryNumberSchema,
  numberMode: z.enum(["automatic", "manual"]).default("automatic"),
  schoolId: z.string().uuid("Debe seleccionar un centro escolar válido"),
  rationQuantity: z.coerce
    .number({ invalid_type_error: "La cantidad es obligatoria" })
    .int("La cantidad debe ser un número entero")
    .positive("La cantidad debe ser mayor que cero"),
  serviceType: z.enum(SERVICE_TYPES),
  menuId: z.string().uuid().nullable().optional(),
  productDescription: z.string().trim().max(3000).optional().or(z.literal("")),
  observations: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type DeliveryNoteFormValues = z.infer<typeof deliveryNoteSchema>;

/** Form schema para "Nuevo Conduce" en modo creación: los centros seleccionados viven en state
 *  del componente (lista), no en el form, para soportar N>=1 con cantidad editable por centro. */
export const deliveryNoteCreateFormSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha obligatoria"),
  deliveryNumber: deliveryNumberSchema,
  numberMode: z.enum(["automatic", "manual"]).default("automatic"),
  serviceType: z.enum(SERVICE_TYPES),
  menuId: z.string().uuid().nullable().optional(),
  productDescription: z.string().trim().max(3000).optional().or(z.literal("")),
  observations: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type DeliveryNoteCreateFormValues = z.infer<typeof deliveryNoteCreateFormSchema>;

/** Payload para crear N conduces desde Nuevo Conduce (multi-select). Cada centro trae su propia
 *  cantidad de raciones. El resto (fecha, menú, descripción, observaciones, tipo de servicio) se
 *  comparte entre todos. Numeración se resuelve en el servidor (automática) o se autoincrementa
 *  desde la primera (manual). */
export const multiDeliveryNoteSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha obligatoria"),
  numberMode: z.enum(["automatic", "manual"]),
  firstDeliveryNumber: deliveryNumberSchema,
  serviceType: z.enum(SERVICE_TYPES),
  menuId: z.string().uuid().nullable().optional(),
  productDescription: z.string().trim().max(3000).optional().or(z.literal("")),
  observations: z.string().trim().max(2000).optional().or(z.literal("")),
  schools: z
    .array(
      z.object({
        schoolId: z.string().uuid("Centro inválido"),
        rationQuantity: z.coerce
          .number({ invalid_type_error: "Cantidad obligatoria" })
          .int("Debe ser un entero")
          .positive("Debe ser mayor que cero"),
      }),
    )
    .min(1, "Seleccione al menos un centro"),
});

export type MultiDeliveryNoteValues = z.infer<typeof multiDeliveryNoteSchema>;

export const quickEntryRowSchema = z.object({
  deliveryNumber: deliveryNumberSchema,
  code: schoolCodeSchema,
  schoolId: z.string().uuid("Código de centro no reconocido"),
  rationQuantity: z.coerce
    .number({ invalid_type_error: "Cantidad obligatoria" })
    .int("Debe ser un número entero")
    .positive("Debe ser mayor que cero"),
});

export const quickEntryBatchSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha obligatoria"),
  serviceType: z.enum(SERVICE_TYPES),
  productDescription: z.string().trim().max(3000).optional().or(z.literal("")),
  rows: z.array(quickEntryRowSchema).min(1, "Agregue al menos una fila"),
});

export type QuickEntryBatchValues = z.infer<typeof quickEntryBatchSchema>;

export const companySettingsSchema = z.object({
  companyName: z.string().trim().min(1, "El nombre de la empresa es obligatorio").max(200),
  rnc: z.string().trim().max(30).optional().or(z.literal("")),
  phone: z.string().trim().max(50).optional().or(z.literal("")),
  email: z.string().trim().email("Correo inválido").optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  dateFormat: z.enum(["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"]).default("DD/MM/YYYY"),
});

export type CompanySettingsFormValues = z.infer<typeof companySettingsSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("Ingrese un correo electrónico válido"),
  password: z.string().min(1, "La contraseña es obligatoria"),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const reopenMonthSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "El motivo debe tener al menos 5 caracteres")
    .max(500, "El motivo es demasiado largo"),
});

export type ReopenMonthFormValues = z.infer<typeof reopenMonthSchema>;

export const importSchoolRowSchema = z.object({
  code: schoolCodeSchema,
  name: z.string().trim().min(1),
  director: z.string().trim().optional().or(z.literal("")),
  phone: z.string().trim().optional().or(z.literal("")),
  address: z.string().trim().optional().or(z.literal("")),
  province: z.string().trim().optional().or(z.literal("")),
  municipality: z.string().trim().optional().or(z.literal("")),
  regionalDistrict: z.string().trim().optional().or(z.literal("")),
  defaultRations: z
    .union([z.coerce.number().int().positive(), z.nan()])
    .optional()
    .transform((v) => (typeof v === "number" && !Number.isNaN(v) ? v : null)),
});

export type ImportSchoolRow = z.infer<typeof importSchoolRowSchema>;
