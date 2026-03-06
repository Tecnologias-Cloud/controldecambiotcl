import { cn } from "@/lib/utils";

interface PriorityBadgeProps {
  priority: string;
}

const priorityConfig: Record<string, { label: string; className: string; description: string }> = {
  baja: {
    label: "Baja",
    className: "bg-success/10 text-success border-success/20",
    description: "Puede esperar, sin urgencia",
  },
  media: {
    label: "Media",
    className: "bg-info/10 text-info border-info/20",
    description: "Atención normal requerida",
  },
  alta: {
    label: "Alta",
    className: "bg-warning/10 text-warning border-warning/20",
    description: "Requiere atención pronto",
  },
  critica: {
    label: "Crítica",
    className: "bg-destructive/10 text-destructive border-destructive/20",
    description: "Urgente - Atención inmediata",
  },
};

export function PriorityBadge({ priority }: PriorityBadgeProps) {
  const config = priorityConfig[priority];
  
  if (!config) return null;

  return (
    <div className={cn(
      "inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm font-medium",
      config.className
    )}>
      <span className="relative flex h-2 w-2">
        <span className={cn(
          "animate-ping absolute inline-flex h-full w-full rounded-full opacity-75",
          priority === "critica" ? "bg-destructive" : "bg-current"
        )} />
        <span className={cn(
          "relative inline-flex rounded-full h-2 w-2",
          priority === "critica" ? "bg-destructive" : "bg-current"
        )} />
      </span>
      <span>{config.label}</span>
      <span className="text-xs opacity-70">— {config.description}</span>
    </div>
  );
}
