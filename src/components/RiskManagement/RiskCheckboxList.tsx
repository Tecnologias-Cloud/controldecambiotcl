import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// Updated risk options per user requirements
export const RISK_OPTIONS = [
  "Posible indisponibilidad temporal del servicio",
  "Impacto en integraciones externas (clientes, partners, etc.)",
  "Cambios en esquema de base de datos",
  "Cambios en tiempos de respuesta / rendimiento",
  "Cambios en autenticación/autorización",
  "Posible impacto en reportes o procesos batch",
  "Impacto en disponibilidad de APIs",
  "Cambio en configuración de red / firewall",
] as const;

// Updated rollback options per user requirements
export const ROLLBACK_OPTIONS = [
  "Volver a la imagen/versión anterior de las APIs",
  "Revertir cambios en base de datos (script de rollback)",
  "Deshabilitar temporalmente las nuevas funcionalidades",
  "Restaurar configuración anterior de los values/deploy",
  "Revertir cambios en reglas de red / firewall",
  "Volver a configuración anterior de balanceadores o rutas",
  "No aplica rollback automático (monitoreo y reversión manual si hay incidentes)",
] as const;

interface RiskCheckboxListProps {
  selectedOptions: string[];
  onOptionsChange: (options: string[]) => void;
  otherText: string;
  onOtherTextChange: (text: string) => void;
  options: readonly string[];
  otherLabel: string;
  otherPlaceholder: string;
}

export function RiskCheckboxList({
  selectedOptions,
  onOptionsChange,
  otherText,
  onOtherTextChange,
  options,
  otherLabel,
  otherPlaceholder,
}: RiskCheckboxListProps) {
  const hasOther = selectedOptions.includes("Otro");

  const handleOptionChange = (option: string, checked: boolean) => {
    if (checked) {
      onOptionsChange([...selectedOptions, option]);
    } else {
      onOptionsChange(selectedOptions.filter((o) => o !== option));
      if (option === "Otro") {
        onOtherTextChange("");
      }
    }
  };

  return (
    <div className="space-y-3">
      {options.map((option) => (
        <div key={option} className="flex items-start space-x-3">
          <Checkbox
            id={`risk-${option}`}
            checked={selectedOptions.includes(option)}
            onCheckedChange={(checked) => handleOptionChange(option, checked as boolean)}
            className="mt-0.5"
          />
          <Label
            htmlFor={`risk-${option}`}
            className="text-sm font-normal cursor-pointer leading-relaxed"
          >
            {option}
          </Label>
        </div>
      ))}

      {/* "Otro" option */}
      <div className="flex items-start space-x-3">
        <Checkbox
          id="risk-otro"
          checked={hasOther}
          onCheckedChange={(checked) => handleOptionChange("Otro", checked as boolean)}
          className="mt-0.5"
        />
        <Label htmlFor="risk-otro" className="text-sm font-normal cursor-pointer">
          {otherLabel}
        </Label>
      </div>

      {hasOther && (
        <div className="ml-7 mt-2">
          <Textarea
            placeholder={otherPlaceholder}
            value={otherText}
            onChange={(e) => onOtherTextChange(e.target.value)}
            rows={2}
            className="text-sm"
          />
        </div>
      )}
    </div>
  );
}

interface LegacyTextDisplayProps {
  text: string | null | undefined;
  label: string;
}

export function LegacyTextDisplay({ text, label }: LegacyTextDisplayProps) {
  if (!text) return null;

  return (
    <div className="mt-4 p-3 bg-muted/50 rounded-lg border border-border/50">
      <p className="text-xs text-muted-foreground mb-2 font-medium">{label}</p>
      <p className="text-sm whitespace-pre-wrap">{text}</p>
    </div>
  );
}
