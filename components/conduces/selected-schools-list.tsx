"use client";

import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { SchoolSearchResult } from "@/types";

export interface SelectedSchoolItem extends SchoolSearchResult {
  rationQuantity: number | "";
}

interface SelectedSchoolsListProps {
  schools: SelectedSchoolItem[];
  onRemove: (schoolId: string) => void;
  onChangeRations: (schoolId: string, value: string) => void;
  disabled?: boolean;
}

/**
 * Lista compacta de centros seleccionados con su cantidad de raciones editable por fila.
 * Se renderiza SOLO cuando hay más de un centro seleccionado; para N=1 el formulario
 * conserva la vista detallada (InfoField + input de raciones único) para no romper la UX actual.
 */
export function SelectedSchoolsList({
  schools,
  onRemove,
  onChangeRations,
  disabled,
}: SelectedSchoolsListProps) {
  if (schools.length === 0) return null;

  return (
    <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Centros seleccionados ({schools.length})
      </p>
      <div className="space-y-2">
        {schools.map((s) => (
          <div
            key={s.id}
            className="flex items-center gap-3 rounded-md border border-border bg-background px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">
                <span className="font-mono">{s.code}</span>
                <span className="mx-1.5 text-muted-foreground">—</span>
                <span className="truncate">{s.name}</span>
              </p>
              {s.director && (
                <p className="truncate text-xs text-muted-foreground">{s.director}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground" htmlFor={`ration-${s.id}`}>
                Raciones
              </label>
              <Input
                id={`ration-${s.id}`}
                type="number"
                min={1}
                step={1}
                value={s.rationQuantity === "" ? "" : s.rationQuantity}
                onChange={(e) => onChangeRations(s.id, e.target.value)}
                disabled={disabled}
                className="w-24 text-right"
                placeholder="0"
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onRemove(s.id)}
              disabled={disabled}
              aria-label={`Quitar ${s.name}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
