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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { createUser, validatePasswordStrength } from '@/lib/auth';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import type { UserRole } from '@/types';

interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export default function CreateUserDialog({
  open,
  onOpenChange,
  onSuccess,
}: CreateUserDialogProps) {
  const { user: currentUser } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    nome: '',
    usuario: '',
    email: '',
    senha: '',
    confirmarSenha: '',
    perfil: 'operador' as UserRole,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const resetForm = () => {
    setFormData({
      nome: '',
      usuario: '',
      email: '',
      senha: '',
      confirmarSenha: '',
      perfil: 'operador',
    });
    setErrors({});
  };

  const handleClose = () => {
    resetForm();
    onOpenChange(false);
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.nome.trim()) {
      newErrors.nome = 'Nome é obrigatório';
    }

    if (!formData.usuario.trim()) {
      newErrors.usuario = 'Usuário é obrigatório';
    } else if (formData.usuario.length < 3) {
      newErrors.usuario = 'Usuário deve ter no mínimo 3 caracteres';
    }

    if (!formData.senha) {
      newErrors.senha = 'Senha é obrigatória';
    } else {
      const passwordValidation = validatePasswordStrength(formData.senha);
      if (!passwordValidation.valid) {
        newErrors.senha = passwordValidation.message;
      }
    }

    if (formData.senha !== formData.confirmarSenha) {
      newErrors.confirmarSenha = 'As senhas não coincidem';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validate()) return;
    if (!currentUser) return;

    setIsLoading(true);
    try {
      const result = await createUser(
        formData.nome,
        formData.usuario,
        formData.senha,
        formData.perfil,
        formData.email || undefined,
        { id: currentUser.id, nome: currentUser.nome }
      );

      if (result.success) {
        toast.success('Usuário criado com sucesso');
        handleClose();
        onSuccess();
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      toast.error('Erro ao criar usuário');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Novo Usuário</DialogTitle>
          <DialogDescription>
            Preencha os dados do novo usuário
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nome">Nome Completo *</Label>
            <Input
              id="nome"
              value={formData.nome}
              onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
              placeholder="Nome do usuário"
            />
            {errors.nome && <p className="text-xs text-destructive">{errors.nome}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="usuario">Usuário *</Label>
            <Input
              id="usuario"
              value={formData.usuario}
              onChange={(e) => setFormData({ ...formData, usuario: e.target.value })}
              placeholder="nome.usuario"
            />
            {errors.usuario && <p className="text-xs text-destructive">{errors.usuario}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">E-mail (opcional)</Label>
            <Input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="email@exemplo.com"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="perfil">Perfil *</Label>
            <Select
              value={formData.perfil}
              onValueChange={(value: UserRole) => setFormData({ ...formData, perfil: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione o perfil" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Administrador</SelectItem>
                <SelectItem value="operador">Operador</SelectItem>
                <SelectItem value="espectador">Espectador</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="user-pwd">Senha *</Label>
            <Input
              id="user-pwd"
              name="user-pwd"
              type="password"
              autoComplete="new-password"
              data-lpignore="true"
              data-form-type="other"
              value={formData.senha}
              onChange={(e) => setFormData({ ...formData, senha: e.target.value })}
              placeholder="Mínimo 8 caracteres"
            />
            {errors.senha && <p className="text-xs text-destructive">{errors.senha}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-pwd">Confirmar Senha *</Label>
            <Input
              id="confirm-pwd"
              name="confirm-pwd"
              type="password"
              autoComplete="new-password"
              data-lpignore="true"
              data-form-type="other"
              value={formData.confirmarSenha}
              onChange={(e) => setFormData({ ...formData, confirmarSenha: e.target.value })}
              placeholder="Repita a senha"
            />
            {errors.confirmarSenha && <p className="text-xs text-destructive">{errors.confirmarSenha}</p>}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose} disabled={isLoading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Criando...' : 'Criar Usuário'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
