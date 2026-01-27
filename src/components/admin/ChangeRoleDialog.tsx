import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { changeUserRole } from '@/lib/auth';
import { markBackupOutdated } from '@/lib/backupStatus';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import type { UserRole } from '@/types';
import { ShieldCheck, Shield, Eye } from 'lucide-react';

interface ChangeRoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetUser: { id: string; usuario: string; nome: string; perfil: UserRole } | null;
  onSuccess: () => void;
}

export default function ChangeRoleDialog({
  open,
  onOpenChange,
  targetUser,
  onSuccess,
}: ChangeRoleDialogProps) {
  const { user: currentUser } = useAuth();
  const [selectedRole, setSelectedRole] = useState<UserRole>('espectador');
  const [isLoading, setIsLoading] = useState(false);

  // Reset selected role when dialog opens
  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen && targetUser) {
      setSelectedRole(targetUser.perfil);
    }
    onOpenChange(isOpen);
  };

  const handleSubmit = async () => {
    if (!currentUser || !targetUser) return;

    if (selectedRole === targetUser.perfil) {
      toast.info('O perfil selecionado é o mesmo atual');
      return;
    }

    setIsLoading(true);
    
    const result = changeUserRole(
      currentUser.id,
      currentUser.nome,
      targetUser.id,
      selectedRole
    );

    if (result.success) {
      markBackupOutdated();
      toast.success(result.message);
      onOpenChange(false);
      onSuccess();
    } else {
      toast.error(result.message);
    }

    setIsLoading(false);
  };

  const getRoleIcon = (role: UserRole) => {
    switch (role) {
      case 'admin': return <ShieldCheck className="h-4 w-4" />;
      case 'operador': return <Shield className="h-4 w-4" />;
      default: return <Eye className="h-4 w-4" />;
    }
  };

  const getRoleDescription = (role: UserRole) => {
    switch (role) {
      case 'admin': return 'Acesso total ao sistema, incluindo gestão de usuários';
      case 'operador': return 'Pode efetuar trocas e gerenciar instrumentos/locais';
      case 'espectador': return 'Apenas visualização de dados, sem permissão de edição';
      default: return '';
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Alterar Perfil de Usuário</DialogTitle>
          <DialogDescription>
            Alterando perfil de <strong>{targetUser?.nome}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Perfil Atual</Label>
            <div className="flex items-center gap-2 p-3 bg-muted rounded-md">
              {targetUser && getRoleIcon(targetUser.perfil)}
              <span className="capitalize font-medium">{targetUser?.perfil}</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="newRole">Novo Perfil *</Label>
            <Select
              value={selectedRole}
              onValueChange={(value: UserRole) => setSelectedRole(value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione o novo perfil" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4" />
                    Administrador
                  </div>
                </SelectItem>
                <SelectItem value="operador">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4" />
                    Operador
                  </div>
                </SelectItem>
                <SelectItem value="espectador">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4" />
                    Espectador
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {getRoleDescription(selectedRole)}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            Cancelar
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={isLoading || selectedRole === targetUser?.perfil}
          >
            {isLoading ? 'Salvando...' : 'Salvar Alteração'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}