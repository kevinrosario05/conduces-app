"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { Loader2, RefreshCw, Save, AlertTriangle } from "lucide-react";
import {
  deliveryNoteSchema,
  deliveryNoteCreateFormSchema,
  type DeliveryNoteFormValues,
  type DeliveryNoteCreateFormValues,
} from "@/lib/validators";
import {
  createDeliveryNoteAction,
  createMultipleDeliveryNotesAction,
  updateDeliveryNoteAction,
  getNextDeliveryNumberAction,
  checkDuplicateNumberAction,
  checkPeriodClosedAction,
} from "@/actions/delivery-notes.actions";
import { getActiveMenusAction } from "@/actions/menus.actions";
import { SchoolCombobox } from "./school-combobox";
import { SelectedSchoolsList, type SelectedSchoolItem } from "./selected-schools-list";
import type { SavedNoteData } from "./save-success-panel";
import { SaveBatchSuccessPanel, type SavedBatchItem } from "./save-batch-success-panel";

/**
 * SaveSuccessPanel importa @react-pdf/renderer (vía ConduceIndividualPdf). Cargarlo
 * estáticamente metía ~500KB en el bundle inicial de Nuevo Conduce aunque el usuario
 * nunca llegara a guardar. Con next/dynamic el chunk del renderer se descarga solo
 * cuando efectivamente mostramos el panel (después de un save exitoso).
 */
const SaveSuccessPanel = dynamic(
  () => import("./save-success-panel").then((m) => ({ default: m.SaveSuccessPanel })),
  { ssr: false, loading: () => <PanelLoading /> },
);

function PanelLoading() {
  return (
    <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Preparando confirmación…
    </div>
  );
}
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SERVICE_TYPES, DEFAULT_SERVICE_TYPE } from "@/lib/constants";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";
import type { DeliveryNoteWithSchool, Menu, SchoolSearchResult } from "@/types";

interface DeliveryNoteFormProps {
  mode: "create" | "edit";
  initialDate: string;
  existingNote?: DeliveryNoteWithSchool;
}

function noteToSchoolResult(note: DeliveryNoteWithSchool): SchoolSearchResult {
  return {
    id: note.school_id,
    code: note.school_code_snapshot,
    name: note.school_name_snapshot,
    director: note.director_snapshot,
    phone: note.phone_snapshot,
    address: note.address_snapshot,
    province: null,
    municipality: note.municipality_snapshot,
    regional_district: note.regional_district_snapshot,
    default_rations: null,
  };
}

export function DeliveryNoteForm({ mode, initialDate, existingNote }: DeliveryNoteFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isFetchingNumber, setIsFetchingNumber] = useState(false);

  // Centros seleccionados: siempre lista. En edit y en create con N=1, len=1 y la UI
  // mantiene el layout actual (InfoField grid + input de raciones único). Al agregar un
  // segundo centro en create, la vista cambia a SelectedSchoolsList compacta por centro.
  const initialSchool = existingNote ? noteToSchoolResult(existingNote) : null;
  const initialRations: number | "" = existingNote?.ration_quantity ?? "";
  const [selectedSchools, setSelectedSchools] = useState<SelectedSchoolItem[]>(
    initialSchool ? [{ ...initialSchool, rationQuantity: initialRations }] : [],
  );

  const [menus, setMenus] = useState<Menu[]>([]);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [periodClosed, setPeriodClosed] = useState(false);
  const [savedSingle, setSavedSingle] = useState<SavedNoteData | null>(null);
  const [savedBatch, setSavedBatch] = useState<SavedBatchItem[] | null>(null);

  // En edit usamos el schema completo (incluye schoolId y rationQuantity) porque es un
  // flujo 1-a-1. En create, los centros y sus raciones viven en selectedSchools (state),
  // no en el form, y se validan manualmente antes del submit.
  const editForm = useForm<DeliveryNoteFormValues>({
    resolver: zodResolver(deliveryNoteSchema),
    defaultValues: {
      date: existingNote?.date ?? initialDate,
      deliveryNumber: existingNote?.delivery_number ?? "",
      numberMode: "automatic",
      schoolId: existingNote?.school_id ?? "",
      rationQuantity: existingNote?.ration_quantity ?? undefined,
      serviceType: (existingNote?.service_type as (typeof SERVICE_TYPES)[number]) ?? DEFAULT_SERVICE_TYPE,
      menuId: existingNote?.menu_id ?? null,
      productDescription: existingNote?.product_description ?? "",
      observations: existingNote?.observations ?? "",
    },
  });

  const createForm = useForm<DeliveryNoteCreateFormValues>({
    resolver: zodResolver(deliveryNoteCreateFormSchema),
    defaultValues: {
      date: initialDate,
      deliveryNumber: "",
      numberMode: "automatic",
      serviceType: DEFAULT_SERVICE_TYPE,
      menuId: null,
      productDescription: "",
      observations: "",
    },
  });

  const isEdit = mode === "edit";

  // Alias de lectura: ambos forms comparten estos campos.
  const dateValue = isEdit ? editForm.watch("date") : createForm.watch("date");
  const numberMode = isEdit ? editForm.watch("numberMode") : createForm.watch("numberMode");
  const deliveryNumber = isEdit ? editForm.watch("deliveryNumber") : createForm.watch("deliveryNumber");
  const debouncedNumber = useDebouncedValue(deliveryNumber, 400);
  const debouncedDate = useDebouncedValue(dateValue, 300);

  const isDirty = isEdit ? editForm.formState.isDirty : createForm.formState.isDirty || selectedSchools.length > 0;
  useUnsavedChangesWarning(isDirty && !isPending && !savedSingle && !savedBatch);

  useEffect(() => {
    getActiveMenusAction().then(setMenus);
  }, []);

  function refreshAutomaticNumber() {
    setIsFetchingNumber(true);
    getNextDeliveryNumberAction()
      .then((next) => {
        if (!next) return;
        if (isEdit) editForm.setValue("deliveryNumber", next, { shouldValidate: true });
        else createForm.setValue("deliveryNumber", next, { shouldValidate: true });
      })
      .finally(() => setIsFetchingNumber(false));
  }

  useEffect(() => {
    if (isEdit) return;
    if (numberMode !== "automatic") return;
    refreshAutomaticNumber();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numberMode, isEdit]);

  // Aviso amistoso de número duplicado (solo aplica a N=1; con N>1 los números se
  // resuelven del lado del servidor y el RPC rechaza duplicados atómicamente).
  useEffect(() => {
    if (!dateValue || !debouncedNumber || selectedSchools.length > 1) {
      setDuplicateWarning(null);
      return;
    }
    checkDuplicateNumberAction(dateValue, debouncedNumber, existingNote?.id).then((exists) => {
      setDuplicateWarning(
        exists
          ? `⚠️ Ya existe un conduce ${debouncedNumber} correspondiente al ${dateValue}. Para reutilizar el número, un administrador debe eliminar definitivamente el conduce existente.`
          : null,
      );
    });
  }, [dateValue, debouncedNumber, existingNote?.id, selectedSchools.length]);

  useEffect(() => {
    if (!debouncedDate) {
      setPeriodClosed(false);
      return;
    }
    let cancelled = false;
    checkPeriodClosedAction(debouncedDate).then((closed) => {
      if (!cancelled) setPeriodClosed(closed);
    });
    return () => {
      cancelled = true;
    };
  }, [debouncedDate]);

  function handleSelectSchool(school: SchoolSearchResult) {
    if (isEdit) {
      // En edit, reemplazar el único centro seleccionado.
      setSelectedSchools([
        {
          ...school,
          rationQuantity: school.default_rations ?? selectedSchools[0]?.rationQuantity ?? "",
        },
      ]);
      editForm.setValue("schoolId", school.id, { shouldValidate: true });
      if (school.default_rations) {
        editForm.setValue("rationQuantity", school.default_rations, { shouldValidate: true });
      }
      return;
    }

    // En create, agregar al final si no está ya. Evita duplicados silenciosos.
    setSelectedSchools((prev) => {
      if (prev.some((s) => s.id === school.id)) {
        toast.info(`${school.name} ya estaba seleccionado.`);
        return prev;
      }
      return [...prev, { ...school, rationQuantity: school.default_rations ?? "" }];
    });
  }

  function handleRemoveSchool(schoolId: string) {
    setSelectedSchools((prev) => prev.filter((s) => s.id !== schoolId));
  }

  function handleChangeRations(schoolId: string, value: string) {
    const parsed = value === "" ? "" : Number(value);
    setSelectedSchools((prev) =>
      prev.map((s) => (s.id === schoolId ? { ...s, rationQuantity: parsed } : s)),
    );
    // En N=1 también sincronizamos el form de create (por si la UI muestra el input único).
    if (!isEdit && selectedSchools.length <= 1) {
      createForm.setValue("productDescription", createForm.getValues("productDescription"), { shouldDirty: true });
    }
  }

  function handleSelectMenu(menuId: string) {
    const menu = menus.find((m) => m.id === menuId);
    if (!menu) return;
    if (isEdit) {
      editForm.setValue("menuId", menu.id);
      editForm.setValue("productDescription", menu.description);
    } else {
      createForm.setValue("menuId", menu.id);
      createForm.setValue("productDescription", menu.description);
    }
  }

  function resetForCreateAnother() {
    setSavedSingle(null);
    setSavedBatch(null);
    setSelectedSchools([]);
    createForm.reset({
      date: initialDate,
      deliveryNumber: "",
      numberMode: "automatic",
      serviceType: DEFAULT_SERVICE_TYPE,
      menuId: null,
      productDescription: "",
      observations: "",
    });
  }

  // ------------------------- SUBMIT -------------------------

  function onSubmitEdit(values: DeliveryNoteFormValues) {
    if (!existingNote) return;
    const fd = new FormData();
    fd.set("date", values.date);
    fd.set("deliveryNumber", values.deliveryNumber);
    fd.set("numberMode", values.numberMode);
    fd.set("schoolId", values.schoolId);
    fd.set("rationQuantity", String(values.rationQuantity));
    fd.set("serviceType", values.serviceType);
    if (values.menuId) fd.set("menuId", values.menuId);
    fd.set("productDescription", values.productDescription ?? "");
    fd.set("observations", values.observations ?? "");

    startTransition(async () => {
      const result = await updateDeliveryNoteAction(existingNote.id, fd);
      if (!result.success) {
        toast.error(result.message);
        if (result.fieldErrors) {
          for (const [field, messages] of Object.entries(result.fieldErrors)) {
            editForm.setError(field as keyof DeliveryNoteFormValues, { message: messages[0] });
          }
        }
        return;
      }
      toast.success(result.message);
      router.push(`/conduces/${existingNote.id}`);
      router.refresh();
    });
  }

  function validateSelectedSchools(): string | null {
    if (selectedSchools.length === 0) return "Seleccione al menos un centro.";
    for (const s of selectedSchools) {
      const qty = typeof s.rationQuantity === "number" ? s.rationQuantity : Number(s.rationQuantity);
      if (!Number.isInteger(qty) || qty <= 0) {
        return `Ingrese una cantidad de raciones válida para ${s.name}.`;
      }
    }
    return null;
  }

  function onSubmitCreate(values: DeliveryNoteCreateFormValues) {
    const error = validateSelectedSchools();
    if (error) {
      toast.error(error);
      return;
    }

    startTransition(async () => {
      // Caso N=1: preserva el flujo single existente y el SaveSuccessPanel con PDF.
      if (selectedSchools.length === 1) {
        const school = selectedSchools[0]!;
        const qty = Number(school.rationQuantity);

        const fd = new FormData();
        fd.set("date", values.date);
        fd.set("deliveryNumber", values.deliveryNumber);
        fd.set("numberMode", values.numberMode);
        fd.set("schoolId", school.id);
        fd.set("rationQuantity", String(qty));
        fd.set("serviceType", values.serviceType);
        if (values.menuId) fd.set("menuId", values.menuId);
        fd.set("productDescription", values.productDescription ?? "");
        fd.set("observations", values.observations ?? "");

        const result = await createDeliveryNoteAction(fd);
        if (!result.success) {
          toast.error(result.message);
          if (result.fieldErrors) {
            for (const [field, messages] of Object.entries(result.fieldErrors)) {
              if (field in createForm.getValues()) {
                createForm.setError(field as keyof DeliveryNoteCreateFormValues, { message: messages[0] });
              }
            }
          }
          return;
        }
        toast.success(result.message);
        setSavedSingle({
          id: result.data!.id,
          deliveryNumber: values.deliveryNumber,
          date: values.date,
          schoolCode: school.code,
          schoolName: school.name,
          director: school.director,
          phone: school.phone,
          address: school.address,
          municipality: school.municipality,
          regionalDistrict: school.regional_district,
          serviceType: values.serviceType,
          productDescription: values.productDescription ?? null,
          rationQuantity: qty,
          observations: values.observations ?? null,
        });
        router.refresh();
        return;
      }

      // Caso N>1: usa la action batch, pantalla de éxito múltiple.
      const result = await createMultipleDeliveryNotesAction({
        date: values.date,
        numberMode: values.numberMode,
        firstDeliveryNumber: values.deliveryNumber,
        serviceType: values.serviceType,
        menuId: values.menuId ?? null,
        productDescription: values.productDescription ?? "",
        observations: values.observations ?? "",
        schools: selectedSchools.map((s) => ({
          schoolId: s.id,
          rationQuantity: Number(s.rationQuantity),
        })),
      });

      if (!result.success) {
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      const batch: SavedBatchItem[] = result.data!.ids.map((id, i) => {
        const school = selectedSchools[i]!;
        return {
          id,
          deliveryNumber: result.data!.deliveryNumbers[i]!,
          schoolCode: school.code,
          schoolName: school.name,
          rationQuantity: Number(school.rationQuantity),
        };
      });
      setSavedBatch(batch);
      router.refresh();
    });
  }

  // ------------------------- RENDER DE PANELES DE ÉXITO -------------------------

  if (savedBatch) {
    return <SaveBatchSuccessPanel notes={savedBatch} onCreateAnother={resetForCreateAnother} />;
  }
  if (savedSingle) {
    return <SaveSuccessPanel note={savedSingle} onCreateAnother={resetForCreateAnother} />;
  }

  // ------------------------- RENDER DEL FORM -------------------------

  const errors = isEdit ? editForm.formState.errors : createForm.formState.errors;
  const multi = selectedSchools.length > 1;
  const singleSchool = selectedSchools.length === 1 ? selectedSchools[0] : null;

  // Registro de campos: cada form tiene sus own register/setValue.
  const registerDate = isEdit ? editForm.register("date") : createForm.register("date");
  const registerDeliveryNumber = isEdit ? editForm.register("deliveryNumber") : createForm.register("deliveryNumber");
  const registerProductDescription = isEdit
    ? editForm.register("productDescription")
    : createForm.register("productDescription");
  const registerObservations = isEdit ? editForm.register("observations") : createForm.register("observations");
  const serviceTypeValue = isEdit ? editForm.watch("serviceType") : createForm.watch("serviceType");
  const setServiceType = (v: string) => {
    if (isEdit) editForm.setValue("serviceType", v as (typeof SERVICE_TYPES)[number]);
    else createForm.setValue("serviceType", v as (typeof SERVICE_TYPES)[number]);
  };
  const setNumberMode = (v: "automatic" | "manual") => {
    if (isEdit) editForm.setValue("numberMode", v);
    else createForm.setValue("numberMode", v);
  };
  const onSubmit = isEdit
    ? editForm.handleSubmit(onSubmitEdit as (v: DeliveryNoteFormValues) => void)
    : createForm.handleSubmit(onSubmitCreate);

  // Ración única: solo visible en edit o en create con N≤1. En N>1 cada fila tiene su input.
  const showSingleRationInput = isEdit || selectedSchools.length <= 1;
  const singleRationValue = isEdit
    ? editForm.watch("rationQuantity")
    : singleSchool
      ? singleSchool.rationQuantity
      : "";

  function onSingleRationChange(v: string) {
    if (isEdit) {
      editForm.setValue("rationQuantity", v === "" ? (undefined as unknown as number) : Number(v), {
        shouldValidate: true,
      });
      return;
    }
    // En create con N=1, el input único mueve selectedSchools[0].rationQuantity.
    if (singleSchool) {
      handleChangeRations(singleSchool.id, v);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Datos del conduce</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="date">Fecha *</Label>
              <Input id="date" type="date" {...registerDate} />
              {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
              {!errors.date && periodClosed && (
                <p className="flex items-center gap-1.5 text-xs text-destructive">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  El período de esta fecha está cerrado. Un administrador debe reabrirlo antes de continuar.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>No. Conduce *</Label>
              {!isEdit && (
                <Tabs value={numberMode} onValueChange={(v) => setNumberMode(v as "automatic" | "manual")} className="mb-1">
                  <TabsList>
                    <TabsTrigger value="automatic">Automático</TabsTrigger>
                    <TabsTrigger value="manual">Manual</TabsTrigger>
                  </TabsList>
                </Tabs>
              )}
              <div className="flex items-center gap-2">
                <Input
                  {...registerDeliveryNumber}
                  readOnly={!isEdit && numberMode === "automatic"}
                  className="font-mono"
                  placeholder="001"
                />
                {!isEdit && numberMode === "automatic" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={isFetchingNumber}
                    onClick={refreshAutomaticNumber}
                    title="Actualizar número"
                  >
                    {isFetchingNumber ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  </Button>
                )}
              </div>
              {errors.deliveryNumber && <p className="text-xs text-destructive">{errors.deliveryNumber.message}</p>}
              {duplicateWarning && selectedSchools.length <= 1 && (
                <p className="flex items-center gap-1.5 text-xs text-warning">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {duplicateWarning}
                </p>
              )}
              {!isEdit && multi && (
                <p className="text-xs text-muted-foreground">
                  {numberMode === "automatic"
                    ? `Se asignarán ${selectedSchools.length} números consecutivos desde el próximo disponible (${deliveryNumber || "001"}).`
                    : `Los siguientes números se autoincrementan desde ${deliveryNumber || "001"}.`}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>
              Código del Centro *
              {!isEdit && multi && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  ({selectedSchools.length} seleccionados)
                </span>
              )}
            </Label>
            <SchoolCombobox
              value={isEdit ? (singleSchool ?? null) : null}
              onSelect={handleSelectSchool}
              placeholder={
                !isEdit && selectedSchools.length > 0
                  ? "Agregar otro centro..."
                  : undefined
              }
              excludeIds={isEdit ? undefined : selectedSchools.map((s) => s.id)}
            />
            {!singleSchool && !multi && !isEdit && (
              <p className="text-xs text-muted-foreground">
                Escriba el código, nombre o director. Puede seleccionar varios centros a la vez.
              </p>
            )}
          </div>

          {/* N = 1: vista detallada (idéntica al comportamiento previo). */}
          {singleSchool && !multi && (
            <div className="grid grid-cols-1 gap-x-6 gap-y-2 rounded-md border border-border bg-muted/30 p-4 text-sm sm:grid-cols-2">
              <InfoField label="Centro" value={singleSchool.name} />
              <InfoField label="Director" value={singleSchool.director} />
              <InfoField label="Teléfono" value={singleSchool.phone} />
              <InfoField label="Dirección" value={singleSchool.address} />
              <InfoField label="Provincia/Municipio" value={singleSchool.municipality} />
              <InfoField label="Regional/Distrito" value={singleSchool.regional_district} />
            </div>
          )}

          {/* N > 1: lista compacta con raciones por centro. */}
          {multi && (
            <SelectedSchoolsList
              schools={selectedSchools}
              onRemove={handleRemoveSchool}
              onChangeRations={handleChangeRations}
              disabled={isPending}
            />
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {showSingleRationInput && (
              <div className="space-y-1.5">
                <Label htmlFor="rationQuantity">Cantidad de raciones *</Label>
                <Input
                  id="rationQuantity"
                  type="number"
                  min={1}
                  step={1}
                  value={singleRationValue === undefined || singleRationValue === null ? "" : singleRationValue}
                  onChange={(e) => onSingleRationChange(e.target.value)}
                  disabled={!isEdit && !singleSchool}
                  placeholder={!isEdit && !singleSchool ? "Seleccione un centro primero" : undefined}
                />
                {isEdit && editForm.formState.errors.rationQuantity && (
                  <p className="text-xs text-destructive">
                    {editForm.formState.errors.rationQuantity.message}
                  </p>
                )}
              </div>
            )}

            <div className={`space-y-1.5 ${!showSingleRationInput ? "sm:col-span-2" : ""}`}>
              <Label htmlFor="serviceType">Tipo de servicio *</Label>
              <Select value={serviceTypeValue} onValueChange={setServiceType}>
                <SelectTrigger id="serviceType">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SERVICE_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {menus.length > 0 && (
            <div className="space-y-1.5">
              <Label>Usar un menú guardado (opcional)</Label>
              <Select onValueChange={handleSelectMenu}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar menú..." />
                </SelectTrigger>
                <SelectContent>
                  {menus.map((menu) => (
                    <SelectItem key={menu.id} value={menu.id}>
                      {menu.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="productDescription">Descripción del producto</Label>
            <Textarea id="productDescription" rows={3} {...registerProductDescription} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="observations">Observaciones</Label>
            <Textarea id="observations" rows={2} {...registerObservations} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isPending || periodClosed}>
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {isEdit
            ? "Guardar cambios"
            : selectedSchools.length > 1
              ? `Guardar ${selectedSchools.length} conduces`
              : "Guardar Conduce"}
        </Button>
      </div>
    </form>
  );
}

function InfoField({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="truncate">{value || "-"}</p>
    </div>
  );
}
