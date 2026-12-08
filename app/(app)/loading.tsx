import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

/**
 * Loading skeleton genérico mientras Next.js resuelve el Server Component de la ruta.
 * Se activa automáticamente en cualquier navegación dentro de /(app)/* y da feedback
 * inmediato en lugar de congelar la pantalla anterior hasta que el nuevo HTML llegue.
 *
 * Mantiene la estructura visual común (page header + card con filas) para que el
 * cambio al contenido real no haga saltar el layout.
 */
export default function AppLoading() {
  return (
    <div>
      <div className="mb-6 space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72" />
      </div>

      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}
