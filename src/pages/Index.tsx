import { FormHeader } from "@/components/FormHeader";
import { ChangeControlForm } from "@/components/ChangeControlForm";

const Index = () => {
  return (
    <div className="min-h-screen bg-background">
      <FormHeader />
      
      <main className="px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="max-w-4xl mx-auto">
          <ChangeControlForm />
        </div>
      </main>
      
      {/* Footer */}
      <footer className="border-t border-border py-6 mt-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} Control de Cambios — 
            Sistema de Gestión de Calidad
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
