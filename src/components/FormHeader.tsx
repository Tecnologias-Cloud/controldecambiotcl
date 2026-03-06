import { FileText, Shield } from "lucide-react";

export function FormHeader() {
  return (
    <header className="relative overflow-hidden">
      {/* Background gradient */}
      <div className="absolute inset-0 gradient-header" />
      
      {/* Decorative elements */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-accent/10 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2" />
      <div className="absolute bottom-0 left-0 w-48 h-48 bg-primary/20 rounded-full blur-2xl transform -translate-x-1/2 translate-y-1/2" />
      
      {/* Content */}
      <div className="relative px-6 py-12 sm:px-8 sm:py-16">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-foreground/10 backdrop-blur-sm">
              <FileText className="h-6 w-6 text-primary-foreground" />
            </div>
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-primary-foreground/10 backdrop-blur-sm">
              <Shield className="h-4 w-4 text-accent" />
              <span className="text-xs font-medium text-primary-foreground/90">
                Control de Calidad
              </span>
            </div>
          </div>
          
          <h1 className="text-3xl sm:text-4xl font-bold text-primary-foreground mb-3">
            Formulario de Control de Cambio
          </h1>
          <p className="text-lg text-primary-foreground/80 max-w-2xl">
            Registre su solicitud de cambio para evaluación del comité. 
            Complete todos los campos requeridos para agilizar el proceso de aprobación.
          </p>
          
          {/* Status indicator */}
          <div className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-foreground/10 backdrop-blur-sm">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-success" />
            </span>
            <span className="text-sm font-medium text-primary-foreground">
              Sistema activo - Recibiendo solicitudes
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
