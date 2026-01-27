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
import { changePassword, validatePasswordStrength } from '@/lib/auth';
import { toast } from 'sonner';
import { ShieldAlert } from 'lucide-react';

interface ForcePasswordChangeDialogProps {
  open: boolean;
  userId: string;
  onSuccess: () => void;
}

export default function ForcePasswordChangeDialog({
  open,
  userId,
  onSuccess,
}: ForcePasswordChangeDialogProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    senhaAtual: '',
    novaSenha: '',
    confirmarSenha: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.senhaAtual) {
      newErrors.senhaAtual = 'Senha atual é obrigatória';
    }

    if (!formData.novaSenha) {
      newErrors.novaSenha = 'Nova senha é obrigatória';
    } else {
      const passwordValidation = validatePasswordStrength(formData.novaSenha);
      if (!passwordValidation.valid) {
        newErrors.novaSenha = passwordValidation.message;
      }
    }

    if (formData.novaSenha !== formData.confirmarSenha) {
      newErrors.confirmarSenha = 'As senhas não coincidem';
    }

    if (formData.senhaAtual === formData.novaSenha) {
      newErrors.novaSenha = 'A nova senha deve ser diferente da atual';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validate()) return;

    setIsLoading(true);
    try {
      const result = await changePassword(userId, formData.senhaAtual, formData.novaSenha);

      if (result.success) {
        toast.success('Senha alterada com sucesso');
        setFormData({ senhaAtual: '', novaSenha: '', confirmarSenha: '' });
        onSuccess();
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      toast.error('Erro ao alterar senha');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <div className="flex items-center gap-2 text-warning">
            <ShieldAlert className="h-5 w-5" />
            <DialogTitle>Troca de Senha Obrigatória</DialogTitle>
          </div>
          <DialogDescription>
            Por motivos de segurança, você precisa criar uma nova senha antes de continuar.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="current-pwd">Senha Atual (Temporária)</Label>
            <Input
              id="current-pwd"
              name="current-pwd"
              type="password"
              autoComplete="current-password"
              data-lpignore="true"
              data-form-type="other"
              value={formData.senhaAtual}
              onChange={(e) => setFormData({ ...formData, senhaAtual: e.target.value })}
              placeholder="Digite a senha recebida"
            />
            {errors.senhaAtual && <p className="text-xs text-destructive">{errors.senhaAtual}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-pwd">Nova Senha</Label>
            <Input
              id="new-pwd"
              name="new-pwd"
              type="password"
              autoComplete="new-password"
              data-lpignore="true"
              data-form-type="other"
              value={formData.novaSenha}
              onChange={(e) => setFormData({ ...formData, novaSenha: e.target.value })}
              placeholder="Mínimo 8 caracteres"
            />
            {errors.novaSenha && <p className="text-xs text-destructive">{errors.novaSenha}</p>}
            <p className="text-xs text-muted-foreground">
              A senha deve conter letras maiúsculas, minúsculas e números
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-new-pwd">Confirmar Nova Senha</Label>
            <Input
              id="confirm-new-pwd"
              name="confirm-new-pwd"
              type="password"
              autoComplete="new-password"
              data-lpignore="true"
              data-form-type="other"
              value={formData.confirmarSenha}
              onChange={(e) => setFormData({ ...formData, confirmarSenha: e.target.value })}
              placeholder="Repita a nova senha"
            />
            {errors.confirmarSenha && <p className="text-xs text-destructive">{errors.confirmarSenha}</p>}
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isLoading} className="w-full">
              {isLoading ? 'Alterando...' : 'Alterar Senha e Continuar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
