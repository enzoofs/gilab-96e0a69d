import { ReactNode, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useBackup } from '@/contexts/BackupContext';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Gauge, Package, Calendar, ArrowLeftRight, Wrench, Users, FileText, Settings, LogOut, Menu, MapPin, Ruler } from 'lucide-react';
import LogoutConfirmDialog from '@/components/LogoutConfirmDialog';
import type { UserRole } from '@/types';

interface AppLayoutProps {
  children: ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const navItems: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: Gauge, roles: ['admin', 'operador', 'espectador'] },
  { href: '/instrumentos', label: 'Instrumentos', icon: Package, roles: ['admin', 'operador', 'espectador'] },
  { href: '/tipos-instrumento', label: 'Tipos', icon: Ruler, roles: ['admin', 'operador'] },
  { href: '/locais', label: 'Locais', icon: MapPin, roles: ['admin', 'operador'] },
  { href: '/trocas', label: 'Trocas', icon: ArrowLeftRight, roles: ['admin', 'operador'] },
  { href: '/calibracoes', label: 'Calibrações', icon: Calendar, roles: ['admin', 'operador'] },
  { href: '/manutencoes', label: 'Manutenções', icon: Wrench, roles: ['admin', 'operador'] },
];

const adminItems: NavItem[] = [
  { href: '/usuarios', label: 'Usuários', icon: Users, roles: ['admin'] },
  { href: '/logs', label: 'Logs', icon: FileText, roles: ['admin'] },
];

export default function AppLayout({ children }: AppLayoutProps) {
  const { user, logout, sessionExpiry } = useAuth();
  const { backupAtualizado } = useBackup();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);

  const handleLogoutClick = () => {
    // Se backup está atualizado, faz logout direto
    if (backupAtualizado) {
      handleConfirmLogout();
    } else {
      // Caso contrário, mostra o dialog de confirmação
      setLogoutDialogOpen(true);
    }
  };

  const handleConfirmLogout = () => {
    logout();
    navigate('/login');
  };

  const formatExpiry = () => {
    if (!sessionExpiry) return '';
    return sessionExpiry.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  // Filter navigation items based on user role
  const filteredNavItems = navItems.filter(item => 
    user?.perfil && item.roles.includes(user.perfil)
  );

  const filteredAdminItems = adminItems.filter(item => 
    user?.perfil && item.roles.includes(user.perfil)
  );

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-sidebar text-sidebar-foreground transform transition-transform duration-200 lg:translate-x-0 lg:static",
        sidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center gap-3 px-4 py-5 border-b border-sidebar-border">
            <div className="w-10 h-10 rounded-lg bg-sidebar-primary flex items-center justify-center">
              <Gauge className="w-5 h-5 text-sidebar-primary-foreground" />
            </div>
            <div>
              <h1 className="font-bold text-sm">SGI Metrologia</h1>
              <p className="text-xs text-sidebar-foreground/60">v1.0.0</p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {filteredNavItems.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                  location.pathname === item.href
                    ? "bg-sidebar-accent text-sidebar-primary"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                )}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </Link>
            ))}

            {filteredAdminItems.length > 0 && (
              <>
                <div className="pt-4 pb-2 px-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/50">Administração</span>
                </div>
                {filteredAdminItems.map((item) => (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                      location.pathname === item.href
                        ? "bg-sidebar-accent text-sidebar-primary"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                    )}
                  >
                    <item.icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                ))}
              </>
            )}
          </nav>

          {/* Footer */}
          <div className="p-3 border-t border-sidebar-border space-y-2">
            <Link 
              to="/perfil" 
              onClick={() => setSidebarOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent",
                location.pathname === '/perfil' && "bg-sidebar-accent text-sidebar-primary"
              )}
            >
              <Users className="w-4 h-4" />
              Meu Perfil
            </Link>
            <Link 
              to="/configuracoes" 
              onClick={() => setSidebarOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent",
                location.pathname === '/configuracoes' && "bg-sidebar-accent text-sidebar-primary"
              )}
            >
              <Settings className="w-4 h-4" />
              Configurações
            </Link>
            <button onClick={handleLogoutClick} className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-destructive">
              <LogOut className="w-4 h-4" />
              Sair
            </button>
          </div>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-14 border-b bg-card flex items-center justify-between px-4 lg:px-6">
          <button className="lg:hidden p-2 -ml-2" onClick={() => setSidebarOpen(true)}>
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex-1" />

          <div className="flex items-center gap-4 text-sm">
            <span className="text-muted-foreground hidden sm:block">
              Sessão até: <span className="font-mono">{formatExpiry()}</span>
            </span>
            <span className="font-medium">{user?.nome}</span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 overflow-auto">
          {children}
        </main>
      </div>

      {/* Logout Confirm Dialog */}
      <LogoutConfirmDialog
        open={logoutDialogOpen}
        onOpenChange={setLogoutDialogOpen}
        onConfirmLogout={handleConfirmLogout}
      />
    </div>
  );
}