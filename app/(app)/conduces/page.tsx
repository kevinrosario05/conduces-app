import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/services/profiles.service";
import { getDeliveryNotes } from "@/services/delivery-notes.service";
import { getCompanySettings } from "@/services/company-settings.service";
import { getClosedPeriodsSet } from "@/services/monthly-closing.service";
import { permissions } from "@/lib/permissions";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DeliveryNotesFiltersBar } from "@/components/conduces/delivery-notes-filters";
import { DeliveryNotesTable } from "@/components/conduces/delivery-notes-table";
import { ExportConducesButton } from "@/components/conduces/export-conduces-button";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import type { DeliveryNotesFilters } from "@/types";

export const dynamic = "force-dynamic";

// Next.js 14.2: searchParams es un objeto síncrono (no Promise) — el
// proyecto está fijado a "next": "^14.2.18" (ver package.json).
interface PageProps {
  searchParams: Record<string, string | undefined>;
}

export default async function ConducesPage({ searchParams }: PageProps) {
  const params = searchParams;
  const supabase = await createClient();

  const page = Number(params.page) || 1;
  const pageSize = Number(params.pageSize) || DEFAULT_PAGE_SIZE;

  const filters: DeliveryNotesFilters = {
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    code: params.code,
    schoolName: params.schoolName,
    deliveryNumber: params.deliveryNumber,
    query: params.query,
    status: (params.status as DeliveryNotesFilters["status"]) ?? "active",
    page,
    pageSize,
    sortBy: (params.sortBy as DeliveryNotesFilters["sortBy"]) ?? "date",
    sortDir: (params.sortDir as DeliveryNotesFilters["sortDir"]) ?? "desc",
  };

  // Las 4 consultas son independientes entre sí — las disparamos en paralelo.
  // Antes `getDeliveryNotes` corría secuencial después del Promise.all, añadiendo
  // un round trip extra en cada carga de la página.
  const [profile, company, closedPeriodsSet, deliveryNotes] = await Promise.all([
    getCurrentProfile(supabase),
    getCompanySettings(supabase),
    getClosedPeriodsSet(supabase),
    getDeliveryNotes(supabase, filters),
  ]);
  const closedPeriods = Array.from(closedPeriodsSet);
  const { rows, count } = deliveryNotes;

  return (
    <div>
      <PageHeader
        title="Conduces"
        description="Historial de entregas de raciones"
        actions={
          <>
            <ExportConducesButton filters={filters} />
            {permissions.canCreateDeliveryNote(profile?.role) && (
              <>
                <Button variant="outline" asChild>
                  <Link href="/conduces/rapido">Registro Rápido</Link>
                </Button>
                <Button asChild>
                  <Link href="/conduces/nuevo">
                    <Plus className="h-4 w-4" />
                    Nuevo Conduce
                  </Link>
                </Button>
              </>
            )}
          </>
        }
      />

      <Card>
        <CardContent className="space-y-4 p-4">
          <DeliveryNotesFiltersBar />
          <div className="overflow-hidden rounded-md border border-border">
            <DeliveryNotesTable notes={rows} role={profile?.role ?? "consulta"} company={company} closedPeriods={closedPeriods} />
            {rows.length > 0 && <PaginationControls page={page} pageSize={pageSize} count={count} />}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
