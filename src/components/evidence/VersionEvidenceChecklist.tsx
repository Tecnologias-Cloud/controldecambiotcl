import { CheckCircle2, Circle, Ban } from "lucide-react";
import { VersionEvidenceStatus } from "@/hooks/useVersionEvidenceStatus";

interface VersionEvidenceChecklistProps {
  evidenceStatus: VersionEvidenceStatus;
}

export default function VersionEvidenceChecklist({ evidenceStatus }: VersionEvidenceChecklistProps) {
  return (
    <div className="space-y-3">
      {evidenceStatus.categories.map((cat) => (
        <div
          key={cat.category}
          className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
            cat.isComplete
              ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-800"
              : "bg-muted/30 border-border"
          }`}
        >
          <div className="mt-0.5">
            {cat.isComplete ? (
              cat.isNotApplicable ? (
                <Ban className="h-5 w-5 text-muted-foreground" />
              ) : (
                <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400" />
              )
            ) : (
              <Circle className="h-5 w-5 text-muted-foreground" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className={`font-medium text-sm ${cat.isComplete ? "text-green-800 dark:text-green-300" : ""}`}>
              {cat.label}
            </p>
            <p className="text-xs text-muted-foreground">{cat.description}</p>
            {cat.isComplete && (
              <p className="text-xs text-green-600 dark:text-green-400 mt-1">
                {cat.isNotApplicable ? "Marcado como N/A" : `${cat.files.length} archivo(s)`}
              </p>
            )}
          </div>
        </div>
      ))}

      {/* Summary */}
      <div className="pt-3 border-t">
        {evidenceStatus.isComplete ? (
          <p className="text-sm text-green-600 dark:text-green-400 font-medium">
            ✓ Todas las categorías están completas
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Faltan {evidenceStatus.missingCategories.length} categoría(s):{" "}
            {evidenceStatus.missingCategories.join(", ")}
          </p>
        )}
      </div>
    </div>
  );
}
