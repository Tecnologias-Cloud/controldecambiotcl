import { CheckCircle2, XCircle, AlertCircle, Loader2 } from "lucide-react";
import { EvidenceStatus } from "@/hooks/useEvidenceStatus";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface EvidenceChecklistProps {
  evidenceStatus: EvidenceStatus;
  compact?: boolean;
}

export default function EvidenceChecklist({ evidenceStatus, compact = false }: EvidenceChecklistProps) {
  const { isLoading, isComplete, categories, missingCategories } = evidenceStatus;

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Verificando evidencias...</span>
      </div>
    );
  }

  if (compact) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {isComplete ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <span className="text-sm font-medium text-green-600">Evidencias completas</span>
            </>
          ) : (
            <>
              <AlertCircle className="h-4 w-4 text-orange-500" />
              <span className="text-sm font-medium text-orange-600">
                Faltan {missingCategories.length} evidencia(s)
              </span>
            </>
          )}
        </div>
        {!isComplete && (
          <div className="flex flex-wrap gap-1">
            {missingCategories.map((cat) => (
              <Badge key={cat} variant="outline" className="text-xs border-orange-300 text-orange-600">
                {cat}
              </Badge>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium">Checklist de Evidencias Pre-Producción</h4>
        <Badge 
          variant={isComplete ? "default" : "outline"}
          className={cn(
            isComplete && "bg-green-600",
            !isComplete && "border-orange-400 text-orange-600"
          )}
        >
          {isComplete ? "Completo" : `${categories.filter(c => c.isComplete).length}/${categories.length}`}
        </Badge>
      </div>

      <div className="space-y-2">
        {categories.map((cat) => (
          <div 
            key={cat.category} 
            className={cn(
              "flex items-center justify-between p-2 rounded-lg border",
              cat.isComplete ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-800" : "bg-muted/30"
            )}
          >
            <div className="flex items-center gap-2">
              {cat.isComplete ? (
                <CheckCircle2 className="h-4 w-4 text-green-600" />
              ) : (
                <XCircle className="h-4 w-4 text-muted-foreground" />
              )}
              <div>
                <span className={cn(
                  "text-sm font-medium",
                  cat.isComplete ? "text-green-700 dark:text-green-400" : "text-muted-foreground"
                )}>
                  {cat.label}
                </span>
                {cat.isNotApplicable && (
                  <Badge variant="secondary" className="ml-2 text-xs">N/A</Badge>
                )}
              </div>
            </div>
            {cat.files.length > 0 && !cat.isNotApplicable && (
              <span className="text-xs text-muted-foreground">
                {cat.files.length} archivo(s)
              </span>
            )}
          </div>
        ))}
      </div>

      {!isComplete && (
        <p className="text-xs text-muted-foreground mt-2">
          Sube las evidencias faltantes o marca "No aplica" para continuar con la aprobación.
        </p>
      )}
    </div>
  );
}
