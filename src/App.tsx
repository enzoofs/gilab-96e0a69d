// App.tsx - Sistema de Gestão de Instrumentos
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { BackupProvider } from "@/contexts/BackupContext";
import AppLayout from "@/components/layout/AppLayout";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import InitSetup, { isSystemInitialized } from "@/pages/InitSetup";
import Dashboard from "@/pages/Dashboard";
import NotFound from "@/pages/NotFound";
import LogsPage from "@/pages/Logs";
import UsersPage from "@/pages/admin/Users";
import ProfilePage from "@/pages/Profile";
import InstrumentsPage from "@/pages/Instruments";
import BalancasPage from "@/pages/Balancas";
import AmperimetrosPage from "@/pages/Amperimetros";
import AfericoesMaquinasPage from "@/pages/AfericoesMaquinas";
import InstrumentDetailPage from "@/pages/InstrumentDetail";
import LocationsPage from "@/pages/Locations";
import ExchangesPage from "@/pages/Exchanges";
import CalibrationsPage from "@/pages/Calibrations";
import CalibrationDetailPage from "@/pages/CalibrationDetail";
import MaintenancesPage from "@/pages/Maintenances";
import MaintenanceDetailPage from "@/pages/MaintenanceDetail";
import InstrumentTypesPage from "@/pages/InstrumentTypes";
import InstrumentsByLocationPage from "@/pages/InstrumentsByLocation";
import InstrumentCountPage from "@/pages/InstrumentCount";
import PainelLaboratorioPage from "@/pages/PainelLaboratorio";
import AuditoriaInternaPage from "@/pages/AuditoriaInterna";
import SettingsPage from "@/pages/Settings";
import ForcePasswordChangeDialog from "@/components/auth/ForcePasswordChangeDialog";
import { canPerformExchange } from "@/lib/auth";
const queryClient = new QueryClient();

function ProtectedRoute({ children, adminOnly = false, operatorOnly = false }: { children: React.ReactNode; adminOnly?: boolean; operatorOnly?: boolean }) {
  const { isAuthenticated, isLoading, user, checkAuth } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Check admin access
  if (adminOnly && user?.perfil !== 'admin') {
    return <Navigate to="/" replace />;
  }

  // Check operator access (admin or operador)
  if (operatorOnly && !canPerformExchange(user)) {
    return <Navigate to="/" replace />;
  }

  // Force password change - BLOQUEIO TOTAL
  if (user?.forcarTrocaSenha) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <ForcePasswordChangeDialog
          open={true}
          userId={user.id}
          onSuccess={() => {
            checkAuth();
          }}
        />
      </div>
    );
  }

  return <AppLayout>{children}</AppLayout>;
}

function AppRoutes() {
  const { isAuthenticated } = useAuth();

  // Check if system is initialized
  if (!isSystemInitialized()) {
    return (
      <Routes>
        <Route path="/setup" element={<InitSetup />} />
        <Route path="*" element={<Navigate to="/setup" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/setup" element={<Navigate to="/login" replace />} />
      <Route
        path="/login"
        element={
          isAuthenticated ? <Navigate to="/" replace /> : <Login />
        }
      />
      <Route path="/registrar" element={<Register />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      {/* User Profile */}
      <Route 
        path="/perfil" 
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        } 
      />
      {/* Admin routes */}
      <Route 
        path="/usuarios" 
        element={
          <ProtectedRoute adminOnly>
            <UsersPage />
          </ProtectedRoute>
        } 
      />
      {/* Instrumentos */}
      <Route path="/instrumentos" element={<ProtectedRoute><InstrumentsPage categoriaItem="instrumento" /></ProtectedRoute>} />
      <Route path="/instrumentos/:id" element={<ProtectedRoute><InstrumentDetailPage /></ProtectedRoute>} />
      {/* Balanças */}
      <Route path="/balancas" element={<ProtectedRoute><BalancasPage /></ProtectedRoute>} />
      <Route path="/balancas/:id" element={<ProtectedRoute><InstrumentDetailPage /></ProtectedRoute>} />
      {/* Amperímetros */}
      <Route path="/amperimetros" element={<ProtectedRoute><AmperimetrosPage /></ProtectedRoute>} />
      <Route path="/amperimetros/:id" element={<ProtectedRoute><InstrumentDetailPage /></ProtectedRoute>} />
      {/* Aferições de Máquinas */}
      <Route path="/afericoes-maquinas" element={<ProtectedRoute><AfericoesMaquinasPage /></ProtectedRoute>} />
      <Route path="/afericoes-maquinas/:id" element={<ProtectedRoute><InstrumentDetailPage /></ProtectedRoute>} />
      {/* Locais - operator only */}
      <Route path="/locais" element={<ProtectedRoute operatorOnly><LocationsPage /></ProtectedRoute>} />
      {/* Tipos de Instrumento - operator only */}
      <Route path="/tipos-instrumento" element={<ProtectedRoute operatorOnly><InstrumentTypesPage /></ProtectedRoute>} />
      {/* Trocas - operator only */}
      <Route path="/trocas" element={<ProtectedRoute operatorOnly><ExchangesPage /></ProtectedRoute>} />
      {/* Calibrações */}
      <Route path="/calibracoes" element={<ProtectedRoute operatorOnly><CalibrationsPage /></ProtectedRoute>} />
      <Route path="/calibracoes/:id" element={<ProtectedRoute operatorOnly><CalibrationDetailPage /></ProtectedRoute>} />
      {/* Manutenções */}
      <Route path="/manutencoes" element={<ProtectedRoute operatorOnly><MaintenancesPage /></ProtectedRoute>} />
      <Route path="/manutencoes/:id" element={<ProtectedRoute operatorOnly><MaintenanceDetailPage /></ProtectedRoute>} />
      {/* Relatórios */}
      <Route path="/relatorios/por-local" element={<ProtectedRoute operatorOnly><InstrumentsByLocationPage /></ProtectedRoute>} />
      <Route path="/contagem" element={<ProtectedRoute operatorOnly><InstrumentCountPage /></ProtectedRoute>} />
      <Route path="/painel-laboratorio" element={<ProtectedRoute><PainelLaboratorioPage /></ProtectedRoute>} />
      {/* Auditoria Interna */}
      <Route path="/auditoria" element={<ProtectedRoute operatorOnly><AuditoriaInternaPage /></ProtectedRoute>} />
      {/* Placeholder routes */}
      <Route path="/logs" element={<ProtectedRoute adminOnly><LogsPage /></ProtectedRoute>} />
      <Route path="/configuracoes" element={<ProtectedRoute><div className="p-4"><h1 className="text-2xl font-bold">Configurações</h1><p className="text-muted-foreground">Em desenvolvimento...</p></div></ProtectedRoute>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <BackupProvider>
            <AppRoutes />
          </BackupProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
