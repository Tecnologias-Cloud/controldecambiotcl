import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";

// Pages
import Auth from "./pages/Auth";
import MainDashboard from "./pages/MainDashboard";
import Dashboard from "./pages/Dashboard";
import NewChangeRequest from "./pages/NewChangeRequest";
import MyRequests from "./pages/MyRequests";
import RequestDetail from "./pages/RequestDetail";
import Profile from "./pages/Profile";
import UsersAdmin from "./pages/admin/Users";
import ProjectsAdmin from "./pages/admin/Projects";
import NotFound from "./pages/NotFound";

// QA Pages
import QACatalog from "./pages/qa/QACatalog";
import NewQARequest from "./pages/qa/NewQARequest";
import QAApprovals from "./pages/qa/QAApprovals";
import QADashboard from "./pages/qa/QADashboard";
import QARequestDetail from "./pages/qa/QARequestDetail";

// Evidence Pages
import VersionEvidence from "./pages/VersionEvidence";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  
  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center">Cargando...</div>;
  }
  
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  
  return <AppLayout>{children}</AppLayout>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAdmin, isLoading } = useAuth();
  
  if (isLoading) return null;
  if (!isAdmin) return <Navigate to="/" replace />;
  
  return <>{children}</>;
}

const AppRoutes = () => (
  <Routes>
    <Route path="/auth" element={<Auth />} />
    <Route path="/" element={<ProtectedRoute><MainDashboard /></ProtectedRoute>} />
    <Route path="/dashboard" element={<Navigate to="/" replace />} />
    <Route path="/prod/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
    <Route path="/nueva-solicitud" element={<ProtectedRoute><NewChangeRequest /></ProtectedRoute>} />
    <Route path="/mis-solicitudes" element={<ProtectedRoute><MyRequests /></ProtectedRoute>} />
    <Route path="/solicitud/:id" element={<ProtectedRoute><RequestDetail /></ProtectedRoute>} />
    <Route path="/perfil" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
    <Route path="/admin/usuarios" element={<ProtectedRoute><AdminRoute><UsersAdmin /></AdminRoute></ProtectedRoute>} />
    <Route path="/admin/proyectos" element={<ProtectedRoute><AdminRoute><ProjectsAdmin /></AdminRoute></ProtectedRoute>} />
    {/* QA Routes */}
    <Route path="/qa/catalogo" element={<ProtectedRoute><QACatalog /></ProtectedRoute>} />
    <Route path="/qa/nueva-solicitud" element={<ProtectedRoute><NewQARequest /></ProtectedRoute>} />
    <Route path="/qa/aprobaciones" element={<ProtectedRoute><QAApprovals /></ProtectedRoute>} />
    <Route path="/qa/dashboard" element={<ProtectedRoute><QADashboard /></ProtectedRoute>} />
    <Route path="/qa/solicitud/:id" element={<ProtectedRoute><QARequestDetail /></ProtectedRoute>} />
    {/* Evidence Routes */}
    <Route path="/evidencias" element={<ProtectedRoute><VersionEvidence /></ProtectedRoute>} />
    <Route path="*" element={<NotFound />} />
  </Routes>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
