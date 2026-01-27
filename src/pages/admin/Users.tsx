import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import {
  getAllUsersWithStatus,
  unlockUser,
  deactivateUser,
  activateUser,
  type UserWithStatus,
} from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import {
  Plus,
  Search,
  MoreHorizontal,
  Unlock,
  KeyRound,
  UserX,
  UserCheck,
  ShieldCheck,
  Shield,
  Eye,
  UserCog,
} from 'lucide-react';
import ConfirmActionDialog from '@/components/admin/ConfirmActionDialog';
import CreateUserDialog from '@/components/admin/CreateUserDialog';
import ResetPasswordDialog from '@/components/admin/ResetPasswordDialog';
import ChangeRoleDialog from '@/components/admin/ChangeRoleDialog';
import type { UserRole } from '@/types';

type StatusFilter = 'all' | 'active' | 'inactive' | 'blocked';

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserWithStatus[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  
  // Dialog states
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [resetPasswordDialog, setResetPasswordDialog] = useState<{
    open: boolean;
    user: { id: string; usuario: string; nome: string } | null;
  }>({ open: false, user: null });
  const [changeRoleDialog, setChangeRoleDialog] = useState<{
    open: boolean;
    user: { id: string; usuario: string; nome: string; perfil: UserRole } | null;
  }>({ open: false, user: null });
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    variant: 'default' | 'destructive';
    action: () => void;
  }>({ open: false, title: '', description: '', variant: 'default', action: () => {} });

  // Check if user is admin
  useEffect(() => {
    if (currentUser && currentUser.perfil !== 'admin') {
      navigate('/');
      toast.error('Acesso negado. Apenas administradores podem acessar esta página.');
    }
  }, [currentUser, navigate]);

  const loadUsers = () => {
    setUsers(getAllUsersWithStatus());
  };

  useEffect(() => {
    loadUsers();
  }, []);

  // Filtered and sorted users
  const filteredUsers = useMemo(() => {
    return users
      .filter((user) => {
        // Search filter
        const matchesSearch =
          user.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
          user.usuario.toLowerCase().includes(searchTerm.toLowerCase()) ||
          user.email?.toLowerCase().includes(searchTerm.toLowerCase());

        // Status filter
        let matchesStatus = true;
        if (statusFilter === 'active') {
          matchesStatus = user.ativo && !user.blockStatus.blocked;
        } else if (statusFilter === 'inactive') {
          matchesStatus = !user.ativo;
        } else if (statusFilter === 'blocked') {
          matchesStatus = user.blockStatus.blocked;
        }

        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => new Date(b.dataCriacao).getTime() - new Date(a.dataCriacao).getTime());
  }, [users, searchTerm, statusFilter]);

  const handleUnlock = (user: UserWithStatus) => {
    if (!currentUser) return;
    
    setConfirmDialog({
      open: true,
      title: 'Desbloquear Usuário',
      description: `Deseja desbloquear o usuário "${user.nome}"? Isso irá resetar as tentativas de login falhas.`,
      variant: 'default',
      action: () => {
        const result = unlockUser(currentUser.id, currentUser.nome, user.usuario);
        if (result.success) {
          toast.success(result.message);
          loadUsers();
        } else {
          toast.error(result.message);
        }
        setConfirmDialog({ ...confirmDialog, open: false });
      },
    });
  };

  const handleDeactivate = (user: UserWithStatus) => {
    if (!currentUser) return;
    
    setConfirmDialog({
      open: true,
      title: 'Desativar Usuário',
      description: `Deseja desativar o usuário "${user.nome}"? O usuário não poderá mais fazer login.`,
      variant: 'destructive',
      action: () => {
        const result = deactivateUser(currentUser.id, currentUser.nome, user.id);
        if (result.success) {
          toast.success(result.message);
          loadUsers();
        } else {
          toast.error(result.message);
        }
        setConfirmDialog({ ...confirmDialog, open: false });
      },
    });
  };

  const handleActivate = (user: UserWithStatus) => {
    if (!currentUser) return;
    
    setConfirmDialog({
      open: true,
      title: 'Reativar Usuário',
      description: `Deseja reativar o usuário "${user.nome}"?`,
      variant: 'default',
      action: () => {
        const result = activateUser(currentUser.id, currentUser.nome, user.id);
        if (result.success) {
          toast.success(result.message);
          loadUsers();
        } else {
          toast.error(result.message);
        }
        setConfirmDialog({ ...confirmDialog, open: false });
      },
    });
  };

  const getRoleBadge = (perfil: string) => {
    switch (perfil) {
      case 'admin':
        return (
          <Badge variant="default" className="gap-1">
            <ShieldCheck className="h-3 w-3" />
            Admin
          </Badge>
        );
      case 'operador':
        return (
          <Badge variant="secondary" className="gap-1">
            <Shield className="h-3 w-3" />
            Operador
          </Badge>
        );
      case 'espectador':
      default:
        return (
          <Badge variant="outline" className="gap-1">
            <Eye className="h-3 w-3" />
            Espectador
          </Badge>
        );
    }
  };

  const getStatusBadge = (user: UserWithStatus) => {
    if (user.blockStatus.blocked) {
      return (
        <Badge variant="destructive" className="gap-1">
          Bloqueado ({user.blockStatus.remainingMinutes}min)
        </Badge>
      );
    }
    if (!user.ativo) {
      return <Badge variant="secondary">Inativo</Badge>;
    }
    return <Badge className="bg-success text-success-foreground">Ativo</Badge>;
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!currentUser || currentUser.perfil !== 'admin') {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Administração de Usuários</h1>
          <p className="text-muted-foreground">
            Gerencie os usuários do sistema
          </p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Novo Usuário
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, usuário ou email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="active">Ativos</SelectItem>
            <SelectItem value="inactive">Inativos</SelectItem>
            <SelectItem value="blocked">Bloqueados</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Users Table */}
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Usuário</TableHead>
              <TableHead>Perfil</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-center">Tentativas</TableHead>
              <TableHead>Criado em</TableHead>
              <TableHead>Último Acesso</TableHead>
              <TableHead className="w-[70px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredUsers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                  Nenhum usuário encontrado
                </TableCell>
              </TableRow>
            ) : (
              filteredUsers.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <div>
                      <div className="font-medium">{user.nome}</div>
                      <div className="text-sm text-muted-foreground">{user.usuario}</div>
                    </div>
                  </TableCell>
                  <TableCell>{getRoleBadge(user.perfil)}</TableCell>
                  <TableCell>{getStatusBadge(user)}</TableCell>
                  <TableCell className="text-center font-mono">
                    {user.blockStatus.tentativas}/3
                  </TableCell>
                  <TableCell className="text-sm">{formatDate(user.dataCriacao)}</TableCell>
                  <TableCell className="text-sm">{formatDate(user.ultimoAcesso)}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {user.blockStatus.blocked && (
                          <DropdownMenuItem onClick={() => handleUnlock(user)}>
                            <Unlock className="h-4 w-4 mr-2" />
                            Desbloquear
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() =>
                            setResetPasswordDialog({
                              open: true,
                              user: { id: user.id, usuario: user.usuario, nome: user.nome },
                            })
                          }
                        >
                          <KeyRound className="h-4 w-4 mr-2" />
                          Resetar Senha
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            setChangeRoleDialog({
                              open: true,
                              user: { id: user.id, usuario: user.usuario, nome: user.nome, perfil: user.perfil },
                            })
                          }
                          disabled={user.id === currentUser.id}
                        >
                          <UserCog className="h-4 w-4 mr-2" />
                          Alterar Perfil
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {user.ativo ? (
                          <DropdownMenuItem
                            onClick={() => handleDeactivate(user)}
                            className="text-destructive focus:text-destructive"
                            disabled={user.id === currentUser.id}
                          >
                            <UserX className="h-4 w-4 mr-2" />
                            Desativar
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onClick={() => handleActivate(user)}>
                            <UserCheck className="h-4 w-4 mr-2" />
                            Reativar
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Dialogs */}
      <CreateUserDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onSuccess={loadUsers}
      />

      <ResetPasswordDialog
        open={resetPasswordDialog.open}
        onOpenChange={(open) => setResetPasswordDialog({ ...resetPasswordDialog, open })}
        targetUser={resetPasswordDialog.user}
        onSuccess={loadUsers}
      />

      <ChangeRoleDialog
        open={changeRoleDialog.open}
        onOpenChange={(open) => setChangeRoleDialog({ ...changeRoleDialog, open })}
        targetUser={changeRoleDialog.user}
        onSuccess={loadUsers}
      />

      <ConfirmActionDialog
        open={confirmDialog.open}
        onOpenChange={(open) => setConfirmDialog({ ...confirmDialog, open })}
        title={confirmDialog.title}
        description={confirmDialog.description}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.action}
      />
    </div>
  );
}
