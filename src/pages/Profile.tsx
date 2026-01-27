import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { changePassword, validatePasswordStrength } from '@/lib/auth';
import { toast } from 'sonner';
import { User, KeyRound, ShieldCheck, Shield, Eye } from 'lucide-react';

export default function ProfilePage() {
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    senhaAtual: '',
    novaSenha: '',
    confirmarSenha: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!user) return null;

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
      const result = await changePassword(user.id, formData.senhaAtual, formData.novaSenha);

      if (result.success) {
        toast.success('Senha alterada com sucesso');
        setFormData({ senhaAtual: '', novaSenha: '', confirmarSenha: '' });
        setErrors({});
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      toast.error('Erro ao alterar senha');
    } finally {
      setIsLoading(false);
    }
  };

  const getRoleBadge = () => {
    switch (user.perfil) {
      case 'admin':
        return (
          <Badge variant="default" className="gap-1">
            <ShieldCheck className="h-3 w-3" />
            Administrador
          </Badge>
        );
      case 'operador':
        return (
          <Badge variant="secondary" className="gap-1">
            <Shield className="h-3 w-3" />
            Operador
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="gap-1">
            <Eye className="h-3 w-3" />
            Visualizador
          </Badge>
        );
    }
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

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Meu Perfil</h1>
        <p className="text-muted-foreground">
          Visualize seus dados e altere sua senha
        </p>
      </div>

      {/* User Info Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Informações do Usuário
          </CardTitle>
          <CardDescription>
            Seus dados cadastrados no sistema
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-muted-foreground">Nome</Label>
              <p className="font-medium">{user.nome}</p>
            </div>
            <div>
              <Label className="text-muted-foreground">Usuário</Label>
              <p className="font-medium">{user.usuario}</p>
            </div>
            <div>
              <Label className="text-muted-foreground">E-mail</Label>
              <p className="font-medium">{user.email || '-'}</p>
            </div>
            <div>
              <Label className="text-muted-foreground">Perfil</Label>
              <div className="mt-1">{getRoleBadge()}</div>
            </div>
            <div>
              <Label className="text-muted-foreground">Cadastrado em</Label>
              <p className="font-medium">{formatDate(user.dataCriacao)}</p>
            </div>
            <div>
              <Label className="text-muted-foreground">Último acesso</Label>
              <p className="font-medium">{formatDate(user.ultimoAcesso)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Change Password Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />
            Alterar Senha
          </CardTitle>
          <CardDescription>
            Atualize sua senha de acesso
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="senhaAtual">Senha Atual</Label>
              <Input
                id="senhaAtual"
                type="password"
                value={formData.senhaAtual}
                onChange={(e) => setFormData({ ...formData, senhaAtual: e.target.value })}
                placeholder="Digite sua senha atual"
              />
              {errors.senhaAtual && (
                <p className="text-xs text-destructive">{errors.senhaAtual}</p>
              )}
            </div>

            <Separator />

            <div className="space-y-2">
              <Label htmlFor="novaSenha">Nova Senha</Label>
              <Input
                id="novaSenha"
                type="password"
                value={formData.novaSenha}
                onChange={(e) => setFormData({ ...formData, novaSenha: e.target.value })}
                placeholder="Mínimo 8 caracteres"
              />
              {errors.novaSenha && (
                <p className="text-xs text-destructive">{errors.novaSenha}</p>
              )}
              <p className="text-xs text-muted-foreground">
                A senha deve conter letras maiúsculas, minúsculas e números
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmarSenha">Confirmar Nova Senha</Label>
              <Input
                id="confirmarSenha"
                type="password"
                value={formData.confirmarSenha}
                onChange={(e) => setFormData({ ...formData, confirmarSenha: e.target.value })}
                placeholder="Repita a nova senha"
              />
              {errors.confirmarSenha && (
                <p className="text-xs text-destructive">{errors.confirmarSenha}</p>
              )}
            </div>

            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Alterando...' : 'Alterar Senha'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
