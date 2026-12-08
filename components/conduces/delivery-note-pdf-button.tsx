"use client";

import { DownloadPdfButton } from "@/components/pdf/download-pdf-button";
import { ConduceIndividualPdf } from "@/components/pdf/conduce-individual-pdf";
import type { CompanySettings, DeliveryNoteWithSchool } from "@/types";

/**
 * Botón de descarga de PDF para una fila de la tabla de conduces.
 * Vive en su propio archivo para poder cargarse de forma dinámica desde la tabla
 * (`next/dynamic`) y así mantener `@react-pdf/renderer` y el componente del PDF
 * fuera del bundle inicial de /conduces. Solo se descarga el chunk cuando el
 * usuario abre el menú de acciones de alguna fila.
 */
export function DeliveryNotePdfButton({
  note,
  company,
}: {
  note: DeliveryNoteWithSchool;
  company: CompanySettings;
}) {
  return (
    <DownloadPdfButton
      variant="ghost"
      label="Descargar PDF"
      fileName={`Conduce_${note.delivery_number}.pdf`}
      document={
        <ConduceIndividualPdf
          note={{
            deliveryNumber: note.delivery_number,
            date: note.date,
            schoolName: note.school_name_snapshot,
            schoolCode: note.school_code_snapshot,
            director: note.director_snapshot,
            phone: note.phone_snapshot,
            address: note.address_snapshot,
            municipality: note.municipality_snapshot,
            regionalDistrict: note.regional_district_snapshot,
            serviceType: note.service_type,
            productDescription: note.product_description,
            rationQuantity: note.ration_quantity,
            observations: note.observations,
            status: note.status,
          }}
          company={{
            companyName: company.company_name,
            rnc: company.rnc,
            phone: company.phone,
            email: company.email,
            address: company.address,
            logoUrl: company.logo_url,
          }}
        />
      }
    />
  );
}
