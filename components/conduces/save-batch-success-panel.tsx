"use client";

import Link from "next/link";
import { CheckCircle2, Eye, FilePlus2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/utils";

export interface SavedBatchItem {
  id: string;
  deliveryNumber: string;
  schoolCode: string;
  schoolName: string;
  rationQuantity: number;
}

interface SaveBatchSuccessPanelProps {
  notes: SavedBatchItem[];
  onCreateAnother: () => void;
}

/**
 * Pantalla de confirmación para la creación múltiple desde Nuevo Conduce.
 * Lista cada conduce guardado con acceso directo a su detalle. Se evita ofrecer
 * descarga de PDF individual aquí porque son N documentos distintos — si el
 * usuario quiere PDFs, ingresa a cada conduce o usa la Relación General desde Reportes.
 */
export function SaveBatchSuccessPanel({ notes, onCreateAnother }: SaveBatchSuccessPanelProps) {
  const totalRations = notes.reduce((acc, n) => acc + n.rationQuantity, 0);

  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success/10">
          <CheckCircle2 className="h-7 w-7 text-success" />
        </div>
        <div>
          <p className="text-lg font-semibold">
            ✅ {notes.length} conduces guardados correctamente
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatNumber(totalRations)} raciones en total
          </p>
        </div>

        <div className="w-full max-w-xl space-y-2 rounded-md border border-border bg-muted/30 p-4 text-left">
          {notes.map((n) => (
            <div
              key={n.id}
              className="flex items-center justify-between gap-3 border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  <span className="font-mono font-semibold">{n.deliveryNumber}</span>
                  <span className="mx-1.5 text-muted-foreground">·</span>
                  <span className="font-mono text-xs text-muted-foreground">{n.schoolCode}</span>
                  <span className="ml-1.5 truncate">{n.schoolName}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatNumber(n.rationQuantity)} raciones
                </p>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/conduces/${n.id}`}>
                  <Eye className="h-4 w-4" />
                  Ver
                </Link>
              </Button>
            </div>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <Button onClick={onCreateAnother}>
            <FilePlus2 className="h-4 w-4" />
            Crear más conduces
          </Button>
          <Button variant="outline" asChild>
            <Link href="/conduces">Ver listado</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
